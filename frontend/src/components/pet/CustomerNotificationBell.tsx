import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  Bell,
  CalendarCheck,
  CheckCheck,
  HeartPulse,
  Loader2,
  Package,
  RotateCcw,
} from 'lucide-react';
import type { Language, UserAccount } from '@/types';
import {
  fetchNotificationsApi,
  markAllNotificationsReadApi,
  markNotificationReadApi,
  type BackendNotificationDTO,
} from '@/services/animora/notificationApi';
import { ORDERS_SYNC_EVENT } from '@/sync/orderSync';
import { formatCustomerNotificationContent } from '@/utils/notificationFormat';

interface CustomerNotificationBellProps {
  lang: Language;
  currentUser: UserAccount | null;
  onOpenBookingCode?: (bookingCode: string) => void;
  onOpenBookings?: () => void;
  onOpenOrderCode?: (orderCode: string) => void;
  onOpenOrders?: () => void;
  onOpenPetProfiles?: () => void;
  onOpenAccount?: () => void;
}

type NotificationTab = 'all' | 'orders' | 'bookings';

function getNotificationMeta(notif: BackendNotificationDTO) {
  const raw = notif as BackendNotificationDTO & {
    type?: string;
    ref_type?: string | null;
    ref_id?: string | number | null;
  };
  const notifType = String(notif.notification_type || raw.type || '').toUpperCase();
  const refType = String(notif.reference_type || raw.ref_type || '').toUpperCase();
  const rawRefId = notif.reference_id ?? raw.ref_id ?? null;
  const refId =
    rawRefId !== null && rawRefId !== undefined && String(rawRefId).trim() !== ''
      ? String(rawRefId).trim()
      : null;

  return { notifId: notif.notification_id ?? notif.id, notifType, refType, refId };
}

function getNotificationCategory(notif: BackendNotificationDTO): 'orders' | 'bookings' | 'system' {
  const { notifType, refType } = getNotificationMeta(notif);
  if (
    refType === 'SHOP_ORDER' ||
    refType === 'RETURN_REQUEST' ||
    notifType.startsWith('ORDER_')
  ) {
    return 'orders';
  }
  if (
    refType === 'APPOINTMENT' ||
    refType === 'PET_HEALTH_SCHEDULE' ||
    notifType.startsWith('BOOKING_') ||
    notifType === 'APPOINTMENT_REMINDER' ||
    notifType === 'CARE_REMINDER' ||
    notifType === 'POSTPAID_LOCKED'
  ) {
    return 'bookings';
  }
  return 'system';
}

function resolveNotificationTarget(notif: BackendNotificationDTO, isVi: boolean): {
  kind: 'order' | 'booking' | 'pet-profiles' | 'account' | null;
  code: string | null;
  ctaLabel: string | null;
} {
  const { notifType, refType, refId } = getNotificationMeta(notif);

  if (refType === 'SHOP_ORDER' || refType === 'RETURN_REQUEST' || notifType.startsWith('ORDER_')) {
    const titleMatch = notif.title?.match(/\b(ORD-[A-Z0-9-]+)\b/i)?.[1] ?? null;
    const code = refId && !refId.includes(':') ? refId : titleMatch;
    const codeInTitle = Boolean(code && notif.title?.includes(code));
    return {
      kind: 'order',
      code,
      ctaLabel:
        code && !codeInTitle
          ? isVi
            ? `Xem đơn hàng #${code} →`
            : `View order #${code} →`
          : isVi
            ? 'Xem chi tiết đơn hàng →'
            : 'View order details →',
    };
  }

  if (refType === 'APPOINTMENT' || notifType.startsWith('BOOKING_') || notifType === 'APPOINTMENT_REMINDER') {
    const titleCode = notif.title?.match(/\b((?:BKG|DL)-[A-Z0-9-]+)\b/i)?.[1] ?? null;
    const cleanRef = refId ? (refId.includes(':') ? refId.split(':')[0] : refId) : null;
    const code = titleCode || (cleanRef && !/^\d+$/.test(cleanRef) ? cleanRef : null) || cleanRef;
    const codeInTitle = Boolean(code && notif.title?.includes(code));
    return {
      kind: 'booking',
      code,
      ctaLabel:
        code && !/^\d+$/.test(code) && !codeInTitle
          ? isVi
            ? `Xem lịch hẹn #${code} →`
            : `View appointment #${code} →`
          : isVi
            ? 'Xem chi tiết lịch hẹn →'
            : 'View appointment details →',
    };
  }

  if (refType === 'PET_HEALTH_SCHEDULE' || notifType === 'CARE_REMINDER') {
    return {
      kind: 'pet-profiles',
      code: null,
      ctaLabel: isVi ? 'Xem hồ sơ thú cưng →' : 'View pet profiles →',
    };
  }

  if (notifType === 'POSTPAID_LOCKED' || refType === 'CUSTOMER') {
    return {
      kind: 'account',
      code: null,
      ctaLabel: isVi ? 'Xem trạng thái tài khoản →' : 'View account status →',
    };
  }

  return { kind: null, code: null, ctaLabel: null };
}

function formatNotificationTime(iso: string | undefined, isVi: boolean): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return isVi ? 'Vừa xong' : 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return isVi ? `${diffMin} phút trước` : `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return isVi ? `${diffHr} giờ trước` : `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return isVi ? `${diffDay} ngày trước` : `${diffDay}d ago`;
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

function getSeverityMeta(severity: string | undefined, isVi: boolean) {
  const normalized = (severity ?? 'INFO').toUpperCase();
  if (normalized === 'URGENT') {
    return {
      label: isVi ? 'Khẩn' : 'Urgent',
      badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
      borderClass: 'border-l-[3px] border-l-rose-500',
    };
  }
  if (normalized === 'WARNING') {
    return {
      label: isVi ? 'Lưu ý' : 'Notice',
      badgeClass: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
      borderClass: 'border-l-[3px] border-l-amber-500',
    };
  }
  return {
    label: null,
    badgeClass: '',
    borderClass: '',
  };
}

/**
 * Chuông thông báo cho người dùng đã đăng nhập — tải trực tiếp từ SQL Server (`/api/v1/notifications`).
 */
export const CustomerNotificationBell = ({
  lang,
  currentUser,
  onOpenBookingCode,
  onOpenBookings,
  onOpenOrderCode,
  onOpenOrders,
  onOpenPetProfiles,
  onOpenAccount,
}: CustomerNotificationBellProps) => {
  const router = useRouter();
  const isVi = lang === 'vi';
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<NotificationTab>('all');
  const [items, setItems] = useState<BackendNotificationDTO[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const loadNotifications = useCallback(async () => {
    if (!currentUser) {
      setItems([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await fetchNotificationsApi({ page: 1, limit: 30 });
      setItems(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isVi
            ? 'Không thể tải thông báo từ máy chủ.'
            : 'Failed to load notifications.'
      );
    } finally {
      setLoading(false);
    }
  }, [currentUser, isVi]);

  useEffect(() => {
    if (!currentUser) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void loadNotifications();
    });
    const timer = window.setInterval(() => {
      void loadNotifications();
    }, 60_000);
    const handleImmediateRefresh = () => {
      void loadNotifications();
    };
    window.addEventListener(ORDERS_SYNC_EVENT, handleImmediateRefresh);
    window.addEventListener('animora-notifications-refresh', handleImmediateRefresh);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener(ORDERS_SYNC_EVENT, handleImmediateRefresh);
      window.removeEventListener('animora-notifications-refresh', handleImmediateRefresh);
    };
  }, [currentUser, loadNotifications]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const filteredItems = useMemo(() => {
    if (activeTab === 'all') return items;
    return items.filter((n) => getNotificationCategory(n) === activeTab);
  }, [items, activeTab]);

  const orderUnreadCount = useMemo(
    () => items.filter((n) => !n.is_read && getNotificationCategory(n) === 'orders').length,
    [items]
  );
  const bookingUnreadCount = useMemo(
    () => items.filter((n) => !n.is_read && getNotificationCategory(n) === 'bookings').length,
    [items]
  );

  if (!currentUser) return null;

  const unreadCount = items.filter((n) => !n.is_read).length;

  const markAllRead = async () => {
    try {
      await markAllNotificationsReadApi();
      setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
    } catch {
      void loadNotifications();
    }
  };

  const handleNotificationClick = async (notif: BackendNotificationDTO) => {
    const { notifId } = getNotificationMeta(notif);
    if (!notif.is_read && notifId) {
      try {
        await markNotificationReadApi(notifId);
        setItems((prev) =>
          prev.map((n) =>
            (n.notification_id ?? n.id) === notifId ? { ...n, is_read: true } : n
          )
        );
      } catch {
        // ignore and reload
      }
    }
    setOpen(false);
    const target = resolveNotificationTarget(notif, isVi);
    if (target.kind === 'order') {
      if (target.code && onOpenOrderCode) {
        onOpenOrderCode(target.code);
      } else if (onOpenOrders) {
        onOpenOrders();
      } else {
        router.push(
          target.code ? `/don-hang?order=${encodeURIComponent(target.code)}` : '/don-hang'
        );
      }
    } else if (target.kind === 'booking') {
      if (target.code && !/^\d+$/.test(target.code) && onOpenBookingCode) {
        onOpenBookingCode(target.code);
      } else if (onOpenBookings) {
        onOpenBookings();
      } else if (target.code && onOpenBookingCode) {
        onOpenBookingCode(target.code);
      } else {
        router.push(
          target.code ? `/lich-hen/${encodeURIComponent(target.code)}` : '/lich-hen'
        );
      }
    } else if (target.kind === 'pet-profiles') {
      if (onOpenPetProfiles) {
        onOpenPetProfiles();
      } else {
        router.push('/ho-so-thu-cung');
      }
    } else if (target.kind === 'account') {
      if (onOpenAccount) {
        onOpenAccount();
      } else {
        router.push('/tai-khoan');
      }
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        data-testid="customer-notification-bell"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) void loadNotifications();
        }}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={
          unreadCount > 0
            ? isVi
              ? `Thông báo của bạn (${unreadCount} chưa đọc)`
              : `Your notifications (${unreadCount} unread)`
            : isVi
              ? 'Thông báo của bạn'
              : 'Your notifications'
        }
        title={isVi ? 'Thông báo của bạn' : 'Your notifications'}
        className="relative w-8.5 h-8.5 rounded-full flex items-center justify-center transition-all duration-200 hover:scale-105 active:scale-95 glass-pill cursor-pointer"
      >
        <Bell className="w-4 h-4" style={{ color: 'var(--primary)' }} />
        {unreadCount > 0 && (
          <span
            data-testid="customer-notification-badge"
            className="absolute -top-1 -right-1 min-w-4.5 h-4.5 px-1 rounded-full bg-rose-600 text-white text-[10px] font-extrabold flex items-center justify-center tabular-nums shadow-md"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={isVi ? 'Thông báo của bạn' : 'Notifications'}
          data-testid="customer-notification-dropdown"
          className="fixed left-4 right-4 top-[calc(var(--nav-h)+8px)] sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[400px] rounded-2xl border shadow-[0_14px_36px_-10px_rgba(59,21,32,0.18)] z-50 overflow-hidden"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
          }}
        >
          <div
            className="px-4 py-3 border-b space-y-2.5"
            style={{ borderColor: 'var(--border)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-sm" style={{ color: 'var(--text)' }}>
                {isVi ? 'Thông báo của bạn' : 'Notifications'}
              </span>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => void markAllRead()}
                  className="text-xs font-bold inline-flex items-center gap-1 hover:underline cursor-pointer"
                  style={{ color: 'var(--primary)' }}
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>{isVi ? 'Đọc tất cả' : 'Mark all read'}</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'all', label: isVi ? 'Tất cả' : 'All', unread: unreadCount },
                  { id: 'orders', label: isVi ? 'Đơn hàng' : 'Orders', unread: orderUnreadCount },
                  { id: 'bookings', label: isVi ? 'Lịch hẹn' : 'Bookings', unread: bookingUnreadCount },
                ] as const
              ).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className="px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--primary)' : 'var(--surface-2)',
                      color: active ? 'var(--on-primary)' : 'var(--text-muted)',
                    }}
                  >
                    <span>{tab.label}</span>
                    {tab.unread > 0 && (
                      <span
                        className="px-1.5 py-0.2 rounded-full text-[10px] font-extrabold"
                        style={{
                          backgroundColor: active ? 'rgba(255,255,255,0.22)' : 'var(--surface)',
                          color: active ? 'var(--on-primary)' : 'var(--primary)',
                        }}
                      >
                        {tab.unread}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="max-h-96 overflow-y-auto overflow-x-hidden scrollbar-thin p-2 space-y-1">
            {loading && items.length === 0 ? (
              <div className="p-6 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{isVi ? 'Đang tải thông báo...' : 'Loading notifications...'}</span>
              </div>
            ) : error ? (
              <div className="p-5 text-center space-y-2.5">
                <AlertCircle className="w-5 h-5 mx-auto text-rose-500" />
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {error}
                </p>
                <button
                  type="button"
                  onClick={() => void loadNotifications()}
                  className="inline-flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-full border cursor-pointer"
                  style={{ borderColor: 'var(--border)', color: 'var(--primary)' }}
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{isVi ? 'Thử lại' : 'Retry'}</span>
                </button>
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="p-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                {isVi ? 'Hiện chưa có thông báo mới trong mục này.' : 'No notifications in this category yet.'}
              </div>
            ) : (
              filteredItems.slice(0, 25).map((notif) => {
                const { notifId, refType } = getNotificationMeta(notif);
                const severity = getSeverityMeta(notif.severity, isVi);
                const timeLabel = formatNotificationTime(notif.created_at, isVi);
                const category = getNotificationCategory(notif);
                const target = resolveNotificationTarget(notif, isVi);
                const cleanTitle = formatCustomerNotificationContent(notif.title, isVi);
                const cleanContent = formatCustomerNotificationContent(notif.content, isVi);
                const CategoryIcon =
                  category === 'orders'
                    ? Package
                    : refType === 'PET_HEALTH_SCHEDULE'
                      ? HeartPulse
                      : CalendarCheck;

                return (
                  <button
                    key={notifId}
                    type="button"
                    onClick={() => void handleNotificationClick(notif)}
                    className={`w-full text-left p-2.5 rounded-xl flex items-start gap-2.5 hover:bg-[var(--surface-2)] transition-colors cursor-pointer ${severity.borderClass}`}
                    style={{
                      backgroundColor: !notif.is_read
                        ? 'rgba(255, 127, 107, 0.065)'
                        : 'transparent',
                    }}
                  >
                    <span
                      className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5"
                      style={{ backgroundColor: 'var(--surface-2)', color: 'var(--primary)' }}
                    >
                      <CategoryIcon className="w-4 h-4" />
                    </span>

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                          {severity.label && (
                            <span
                              className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wide shrink-0 ${severity.badgeClass}`}
                            >
                              {severity.label}
                            </span>
                          )}
                          <span className="text-xs font-bold leading-snug break-words" style={{ color: 'var(--text)' }}>
                            {cleanTitle}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                          {timeLabel && (
                            <span className="text-[10px] font-medium whitespace-nowrap" style={{ color: 'var(--text-muted)' }}>
                              {timeLabel}
                            </span>
                          )}
                          {!notif.is_read && (
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
                          )}
                        </div>
                      </div>

                      {cleanContent && (
                        <p className="text-[11px] leading-snug line-clamp-2" style={{ color: 'var(--text-muted)' }}>
                          {cleanContent}
                        </p>
                      )}

                      {target.ctaLabel && (
                        <span
                          className="inline-block text-[11px] font-bold"
                          style={{ color: 'var(--primary)' }}
                        >
                          {target.ctaLabel}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
