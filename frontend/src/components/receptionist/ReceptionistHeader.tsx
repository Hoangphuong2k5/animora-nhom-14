"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  CalendarOff,
  CalendarPlus,
  CheckCheck,
  ConciergeBell,
  ExternalLink,
  FileSpreadsheet,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { devLogoutAction } from "@/actions/auth.action";
import { ROUTES } from "@/constants/config.constant";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  PortalHeader,
  PortalQuickSearch,
  PortalSearchResultItem,
  PortalUserMenu,
} from "@/components/shared/portal";
import {
  markAllReceptionistNotificationsRead,
  readReceptionistNotifications,
  RECEPTIONIST_SYNC_EVENT,
  type ReceptionistNotification,
} from "@/data/receptionistOpsData";
import { formatDateTimeDdMmYyyy } from "@/utils/dateFormat";
import { useReceptionistActor } from "@/hooks/receptionist/useReceptionistActor";

export default function ReceptionistHeader() {
  const router = useRouter();
  const { actorId, actorName, actorEmail, initials } = useReceptionistActor();
  const [searchQuery, setSearchQuery] = useState("");
  const [notifications, setNotifications] = useState<ReceptionistNotification[]>(
    []
  );

  useEffect(() => {
    const syncNotifs = () =>
      setNotifications(readReceptionistNotifications(actorId));
    syncNotifs();
    window.addEventListener(RECEPTIONIST_SYNC_EVENT, syncNotifs);
    window.addEventListener("storage", syncNotifs);
    return () => {
      window.removeEventListener(RECEPTIONIST_SYNC_EVENT, syncNotifs);
      window.removeEventListener("storage", syncNotifs);
    };
  }, [actorId]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => n.unread).length,
    [notifications]
  );

  const quickLinks: PortalSearchResultItem[] = useMemo(
    () => [
      {
        id: "rql-counter",
        title: "Quầy Tiếp nhận, Check-in & Thu tiền",
        href: ROUTES.RECEPTIONIST,
        icon: ConciergeBell,
      },
      {
        id: "rql-booking",
        title: "Đặt lịch giúp khách (Làm ngay / Hẹn giờ)",
        href: ROUTES.RECEPTIONIST_BOOKING,
        icon: CalendarPlus,
      },
      {
        id: "rql-customers",
        title: "Tra cứu SĐT, Khách vãng lai & Tạo TK Web",
        href: ROUTES.RECEPTIONIST_CUSTOMERS,
        icon: Users,
      },
      {
        id: "rql-audit",
        title: "Hóa đơn, Hoàn/Bù tiền & Audit Log",
        href: ROUTES.RECEPTIONIST_AUDIT,
        icon: FileSpreadsheet,
      },
      {
        id: "rql-leave",
        title: "Xin nghỉ phép (Quỹ 4 ngày/tháng)",
        href: ROUTES.RECEPTIONIST_LEAVE,
        icon: CalendarOff,
      },
    ],
    []
  );

  const allSearchItems: PortalSearchResultItem[] = useMemo(
    () => [
      {
        id: "r-counter",
        title: "Bàn Quầy Tiếp Nhận & Thu Ngân",
        subtitle: "Check-in, Dời 30 phút, Không đến, Điều chỉnh giá theo cân & Thu tiền",
        category: "Vận hành quầy",
        href: ROUTES.RECEPTIONIST,
        icon: ConciergeBell,
        badge: "Lễ tân",
      },
      {
        id: "r-booking",
        title: "Đặt Lịch Giúp Khách Hàng Tại Quầy",
        subtitle: "Giao diện đặt lịch KH nhúng tại quầy • Làm ngay hoặc Hẹn giờ",
        category: "Đặt lịch",
        href: ROUTES.RECEPTIONIST_BOOKING,
        icon: CalendarPlus,
      },
      {
        id: "r-customers",
        title: "Khách Vãng Lai, Thú Cưng & Tạo Tài Khoản Web",
        subtitle: "Tìm SĐT chống trùng, tạo hồ sơ 4 loài và kích hoạt OTP/Mật khẩu",
        category: "Khách hàng",
        href: ROUTES.RECEPTIONIST_CUSTOMERS,
        icon: Users,
      },
      {
        id: "r-audit",
        title: "Hóa Đơn Dịch Vụ, Hoàn/Bù Tiền & Nhật Ký Audit",
        subtitle: "Tra cứu hóa đơn đã xuất và lịch sử thao tác của Lễ tân",
        category: "Đối soát",
        href: ROUTES.RECEPTIONIST_AUDIT,
        icon: FileSpreadsheet,
      },
      {
        id: "r-leave",
        title: "Xin Nghỉ Phép (Lễ Tân)",
        subtitle: "Gửi đơn nghỉ nguyên ngày gửi Quản lý duyệt & theo dõi quỹ 4 ngày/tháng",
        category: "Nhân sự",
        href: ROUTES.RECEPTIONIST_LEAVE,
        icon: CalendarOff,
      },
      {
        id: "r-customer-ui",
        title: "Mở Trang Đặt Lịch Khách Hàng (/dat-lich)",
        subtitle: "Truy cập trực tiếp trang đặt lịch phía khách hàng",
        category: "Kênh KH",
        href: "/dat-lich",
        icon: ExternalLink,
      },
    ],
    []
  );

  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase().trim();
    return allSearchItems.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle?.toLowerCase().includes(q) ||
        item.category?.toLowerCase().includes(q)
    );
  }, [searchQuery, allSearchItems]);

  const handleLogout = async () => {
    try {
      await devLogoutAction();
      localStorage.removeItem("animora_current_user");
      window.dispatchEvent(new Event("animora_user_sync"));
      toast.info("Đã đăng xuất khỏi cổng Lễ tân!");
      router.push(ROUTES.LOGIN);
      router.refresh();
    } catch {
      window.location.href = ROUTES.LOGIN;
    }
  };

  return (
    <PortalHeader
      searchSlot={
        <PortalQuickSearch
          id="receptionist-quick-search"
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          placeholder="Tìm nghiệp vụ quầy, đặt lịch giúp, hóa đơn... (Ctrl+K)"
          results={searchResults}
          quickLinks={quickLinks}
          onSelectResult={(item) => {
            if (item.href) router.push(item.href);
          }}
        />
      }
      notificationSlot={
        <Popover>
          <PopoverTrigger
            type="button"
            aria-label="Thông báo Quầy Lễ tân"
            className="relative w-9 h-9 rounded-xl border border-zinc-200/80 dark:border-border bg-white/90 dark:bg-card hover:bg-zinc-50 dark:hover:bg-muted inline-flex items-center justify-center text-zinc-700 dark:text-foreground cursor-pointer transition-colors"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-extrabold inline-flex items-center justify-center">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </PopoverTrigger>
          <PopoverContent
            align="end"
            className="w-80 sm:w-96 p-0 rounded-2xl overflow-hidden shadow-xl"
          >
            <div className="px-4 py-3 border-b border-zinc-100 dark:border-border flex items-center justify-between">
              <span className="text-xs font-extrabold text-zinc-900 dark:text-foreground">
                Thông báo Quầy Lễ tân ({notifications.length})
              </span>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    markAllReceptionistNotificationsRead(actorId);
                    setNotifications(readReceptionistNotifications(actorId));
                  }}
                  className="text-[11px] font-bold text-[#6B1F2E] dark:text-[#FF7F6B] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Đánh dấu đã đọc
                </button>
              )}
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-zinc-100 dark:divide-border">
              {notifications.length === 0 ? (
                <div className="p-6 text-center text-xs text-zinc-400">
                  Chưa có thông báo mới từ Quản lý.
                </div>
              ) : (
                notifications.slice(0, 8).map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      markAllReceptionistNotificationsRead(actorId);
                      setNotifications(readReceptionistNotifications(actorId));
                      router.push(ROUTES.RECEPTIONIST_LEAVE);
                    }}
                    className={`w-full text-left p-3.5 hover:bg-zinc-50 dark:hover:bg-muted/50 transition-colors cursor-pointer space-y-0.5 ${
                      n.unread ? "bg-amber-50/50 dark:bg-amber-950/20" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-zinc-900 dark:text-foreground">
                        {n.title}
                      </span>
                      {n.unread && (
                        <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-zinc-600 dark:text-zinc-300 leading-relaxed">
                      {n.body}
                    </p>
                    <div className="text-[10px] text-zinc-400">
                      {formatDateTimeDdMmYyyy(n.createdAt)}
                    </div>
                  </button>
                ))
              )}
            </div>
          </PopoverContent>
        </Popover>
      }
      showThemeToggle={true}
      userSlot={
        <PortalUserMenu
          name={actorName}
          subtitle={actorEmail}
          initials={initials}
          avatarFallbackClassName="bg-linear-to-br from-amber-600 to-orange-600 text-white font-bold text-[11px]"
          avatarRingClassName="ring-amber-500/20 dark:ring-amber-400/25"
          triggerHoverClassName="hover:border-amber-400/60 dark:hover:border-amber-400/50"
          roleBadge={{
            label: "Lễ tân",
            icon: ConciergeBell,
            className:
              "bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300",
          }}
          menuItems={[
            {
              label: "Quầy Tiếp Nhận & Thu Ngân",
              icon: ConciergeBell,
              iconClassName: "text-amber-600 dark:text-amber-400",
              onClick: () => router.push(ROUTES.RECEPTIONIST),
            },
            {
              label: "Đặt Lịch Giúp Khách",
              icon: CalendarPlus,
              iconClassName: "text-amber-600 dark:text-amber-400",
              onClick: () => router.push(ROUTES.RECEPTIONIST_BOOKING),
            },
            {
              label: "Khách Vãng Lai & Thú Cưng",
              icon: Users,
              iconClassName: "text-amber-600 dark:text-amber-400",
              onClick: () => router.push(ROUTES.RECEPTIONIST_CUSTOMERS),
            },
            {
              label: "Hóa Đơn & Nhật Ký Audit",
              icon: FileSpreadsheet,
              iconClassName: "text-amber-600 dark:text-amber-400",
              onClick: () => router.push(ROUTES.RECEPTIONIST_AUDIT),
            },
            {
              label: "Xin Nghỉ Phép",
              icon: CalendarOff,
              iconClassName: "text-amber-600 dark:text-amber-400",
              onClick: () => router.push(ROUTES.RECEPTIONIST_LEAVE),
            },
          ]}
          logoutLabel="Đăng xuất Lễ tân"
          onLogout={handleLogout}
        />
      }
    />
  );
}

