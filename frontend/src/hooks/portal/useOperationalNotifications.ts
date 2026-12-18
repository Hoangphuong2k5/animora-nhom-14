"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { PortalNotificationItem } from "@/components/shared/portal";
import {
  fetchNotificationsApi,
  markAllNotificationsReadApi,
  markNotificationReadApi,
  type BackendNotificationDTO,
} from "@/services/animora/notificationApi";
import {
  mapOperationalNotifications,
  type OperationalPortal,
} from "@/utils/operationalNotifications";

/**
 * Hook dùng chung cho chuông thông báo Quản lý & Admin (đọc SQL Server /notifications).
 */
export function useOperationalNotifications(portal: OperationalPortal) {
  const router = useRouter();
  const [showNotifications, setShowNotifications] = useState(false);
  const [sqlNotifs, setSqlNotifs] = useState<BackendNotificationDTO[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadNotifications = useCallback(async (withSpinner = false) => {
    if (withSpinner) setIsRefreshing(true);
    try {
      const list = await fetchNotificationsApi({ limit: 30 });
      setSqlNotifs(list);
    } catch {
      // Giữ danh sách hiện tại nếu mất mạng tạm thời
    } finally {
      if (withSpinner) setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void loadNotifications();
    });
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadNotifications();
      }
    }, 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [loadNotifications]);

  const popoverItems: PortalNotificationItem[] = useMemo(
    () => mapOperationalNotifications(sqlNotifs, portal),
    [sqlNotifs, portal]
  );

  const unreadCount = useMemo(
    () => popoverItems.filter((n) => n.unread).length,
    [popoverItems]
  );

  const handleNotificationsOpenChange = useCallback(
    (open: boolean) => {
      if (open) {
        void loadNotifications();
      }
      setShowNotifications(open);
    },
    [loadNotifications]
  );

  const markAllAsRead = useCallback(async () => {
    try {
      await markAllNotificationsReadApi();
      setSqlNotifs((prev) => prev.map((n) => ({ ...n, is_read: true })));
      toast.success("Đã đánh dấu tất cả thông báo là đã đọc!");
    } catch {
      toast.error("Không thể cập nhật trạng thái thông báo.");
    }
  }, []);

  const handleSelectNotification = useCallback(
    (item: PortalNotificationItem) => {
      const numId = Number(item.id);
      if (item.unread && Number.isFinite(numId) && numId > 0) {
        setSqlNotifs((prev) =>
          prev.map((n) =>
            Number(n.notification_id ?? n.id) === numId ? { ...n, is_read: true } : n
          )
        );
        void markNotificationReadApi(numId).catch(() => {});
      }
      if (item.href) {
        setShowNotifications(false);
        router.push(item.href);
      }
    },
    [router]
  );

  return {
    showNotifications,
    popoverItems,
    unreadCount,
    isRefreshing,
    handleNotificationsOpenChange,
    refreshNotifications: () => void loadNotifications(true),
    markAllAsRead,
    handleSelectNotification,
  };
}
