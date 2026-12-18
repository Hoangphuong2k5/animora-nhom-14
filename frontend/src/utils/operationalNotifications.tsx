import React from "react";
import { AlertTriangle, Clock, Package, UserCheck } from "lucide-react";
import { ROUTES } from "@/constants/config.constant";
import { remapPortalHrefForAdmin } from "@/policies/dashboardPolicy";
import type { PortalNotificationItem } from "@/components/shared/portal";
import type { BackendNotificationDTO } from "@/services/animora/notificationApi";

export type OperationalPortal = "manager" | "admin" | "receptionist";

/**
 * Xác định route đích khi click vào thông báo vận hành trong cổng Quản lý, Admin hoặc Lễ tân.
 */
export function resolveOperationalNotifHref(
  n: BackendNotificationDTO,
  portal: OperationalPortal
): string {
  const refType = String(n.reference_type || "").toUpperCase();
  const notifType = String(n.notification_type || "").toUpperCase();
  const refId = n.reference_id ? String(n.reference_id).trim() : "";

  if (portal === "receptionist") {
    if (refType.startsWith("/receptionist")) {
      return refType;
    }
    if (refType.includes("LEAVE") || notifType.includes("LEAVE")) {
      return ROUTES.RECEPTIONIST_LEAVE;
    }
    if (
      refType.includes("CUSTOMER") ||
      refType.includes("USER") ||
      notifType.includes("CUSTOMER") ||
      notifType.includes("USER")
    ) {
      return ROUTES.RECEPTIONIST_CUSTOMERS;
    }
    if (
      notifType.includes("AUDIT") ||
      notifType.includes("INVOICE") ||
      notifType.includes("REFUND")
    ) {
      return ROUTES.RECEPTIONIST_AUDIT;
    }
    return ROUTES.RECEPTIONIST;
  }

  if (refType.startsWith("/")) {
    return portal === "admin" ? remapPortalHrefForAdmin(refType) : refType;
  }

  const bookingsBase =
    portal === "admin" ? ROUTES.ADMIN_BOOKINGS : ROUTES.MANAGER_BOOKINGS;
  const staffBase =
    portal === "admin" ? ROUTES.ADMIN_STAFF : ROUTES.MANAGER_STAFF;
  const shopBase =
    portal === "admin" ? ROUTES.ADMIN_SHOP : ROUTES.MANAGER_SHOP;

  if (refType.includes("EMERGENCY") || notifType.includes("EMERGENCY")) {
    return portal === "manager" ? `${bookingsBase}?status=emergency` : bookingsBase;
  }
  if (
    refType.includes("APPOINTMENT") ||
    notifType.includes("APPOINTMENT") ||
    notifType.includes("BOOKING")
  ) {
    return refId && !/^\d+$/.test(refId)
      ? `${bookingsBase}?code=${encodeURIComponent(refId)}`
      : bookingsBase;
  }
  if (refType.includes("LEAVE") || notifType.includes("LEAVE")) {
    return `${staffBase}?tab=requests`;
  }
  if (notifType.includes("STAFF") || notifType.includes("SALARY")) {
    return staffBase;
  }
  if (
    refType.includes("PROPOSAL") ||
    notifType.includes("RESTOCK") ||
    notifType.includes("STOCK") ||
    refType.includes("PO") ||
    notifType.includes("PO_")
  ) {
    return `${shopBase}?tab=suppliers`;
  }
  if (refType.includes("ORDER") || notifType.includes("ORDER")) {
    return `${shopBase}?tab=orders`;
  }
  if (refType.includes("USER") || notifType.includes("USER")) {
    return portal === "admin" ? ROUTES.ADMIN_USERS : ROUTES.MANAGER_CUSTOMERS;
  }
  return portal === "admin" ? ROUTES.ADMIN : ROUTES.MANAGER;
}

export function getOperationalNotifIcon(n: BackendNotificationDTO): React.ReactNode {
  const t = String(n.notification_type || "").toUpperCase();
  const sev = String(n.severity || "").toUpperCase();
  if (sev === "URGENT" || t.includes("EMERGENCY")) {
    return <AlertTriangle className="size-4" />;
  }
  if (
    t.includes("STOCK") ||
    t.includes("PO") ||
    t.includes("ORDER") ||
    t.includes("RESTOCK")
  ) {
    return <Package className="size-4 text-amber-500" />;
  }
  if (t.includes("LEAVE") || t.includes("STAFF") || t.includes("SALARY")) {
    return <UserCheck className="size-4 text-indigo-500" />;
  }
  return <Clock className="size-4 text-sky-500" />;
}

function normalizeSeverity(raw?: string): PortalNotificationItem["severity"] {
  const s = String(raw || "").toUpperCase();
  if (s === "URGENT") return "urgent";
  if (s === "WARNING") return "warning";
  return "info";
}

export function mapOperationalNotifications(
  rows: BackendNotificationDTO[],
  portal: OperationalPortal
): PortalNotificationItem[] {
  return rows.map((n) => ({
    id: String(n.notification_id ?? n.id),
    title: n.title,
    description: n.content,
    time: n.created_at,
    unread: !n.is_read,
    severity: normalizeSeverity(n.severity),
    icon: getOperationalNotifIcon(n),
    href: resolveOperationalNotifHref(n, portal),
  }));
}
