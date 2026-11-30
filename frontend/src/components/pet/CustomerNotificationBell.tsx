import React, { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import type { Language, UserAccount } from '@/types';
import {
  CUSTOMER_NOTIFICATIONS_EVENT,
  CUSTOMER_NOTIFICATIONS_KEY,
  type CustomerPortalNotification,
} from '@/utils/bookingPolicy';
import { cleanBookingPhoneDigits } from '@/data/serviceBookingData';

interface CustomerNotificationBellProps {
  lang: Language;
  currentUser: UserAccount | null;
  onOpenBookingCode?: (bookingCode: string) => void;
}

function readUserNotifications(phone: string): CustomerPortalNotification[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CUSTOMER_NOTIFICATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const normUserPhone = cleanBookingPhoneDigits(phone);
    return (parsed as CustomerPortalNotification[]).filter((n) => {
      if (!normUserPhone) return true;
      const nPhone = cleanBookingPhoneDigits(n.phone || '');
      return !nPhone || nPhone === normUserPhone;
    });
  } catch {
    return [];
  }
}

/**
 * Chuông thông báo cho Khách hàng trên Navbar — đọc trực tiếp `CUSTOMER_NOTIFICATIONS_KEY`
 * & lắng nghe `CUSTOMER_NOTIFICATIONS_EVENT` (PA1/PA2 nghỉ đột xuất, Voucher 15%, biến động cân tại quầy).
 */
export const CustomerNotificationBell = ({
  lang,
  currentUser,
  onOpenBookingCode,
}: CustomerNotificationBellProps) => {
  const isVi = lang === 'vi';
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<CustomerPortalNotification[]>([]);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!currentUser) return;
    const refresh = () => setItems(readUserNotifications(currentUser.phone || ''));
    refresh();
    window.addEventListener(CUSTOMER_NOTIFICATIONS_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(CUSTOMER_NOTIFICATIONS_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [currentUser]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  if (!currentUser) return null;

  const unreadCount = items.filter((n) => n.unread).length;

  const markAllRead = () => {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(CUSTOMER_NOTIFICATIONS_KEY);
      const all: CustomerPortalNotification[] = raw ? JSON.parse(raw) : [];
      const ids = new Set(items.map((i) => i.id));
      const updated = all.map((n) => (ids.has(n.id) ? { ...n, unread: false } : n));
      window.localStorage.setItem(CUSTOMER_NOTIFICATIONS_KEY, JSON.stringify(updated));
      window.dispatchEvent(new Event(CUSTOMER_NOTIFICATIONS_EVENT));
    } catch {
      // ignore storage errors
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        data-testid="customer-notification-bell"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={isVi ? 'Thông báo của bạn' : 'Your notifications'}
        className="relative w-10 h-10 rounded-full border flex items-center justify-center transition-colors hover:bg-[var(--surface-2)] cursor-pointer"
        style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span
            data-testid="customer-notification-badge"
            className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-extrabold flex items-center justify-center tabular-nums"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          data-testid="customer-notification-dropdown"
          className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border shadow-xl z-50 overflow-hidden"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
          }}
        >
          <div
            className="px-4 py-3 border-b flex items-center justify-between gap-2"
            style={{ borderColor: 'var(--border)' }}
          >
            <span className="font-bold text-sm" style={{ color: 'var(--text)' }}>
              {isVi ? 'Thông báo phòng khám' : 'Clinic Notifications'}
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="text-xs font-bold inline-flex items-center gap-1 hover:underline cursor-pointer"
                style={{ color: 'var(--primary)' }}
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>{isVi ? 'Đọc tất cả' : 'Mark all read'}</span>
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y" style={{ borderColor: 'var(--border)' }}>
            {items.length === 0 ? (
              <div className="p-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                {isVi ? 'Hiện chưa có thông báo mới.' : 'No notifications yet.'}
              </div>
            ) : (
              items.slice(0, 15).map((notif) => (
                <button
                  key={notif.id}
                  type="button"
                  onClick={() => {
                    markAllRead();
                    setOpen(false);
                    if (notif.bookingCode && onOpenBookingCode) {
                      onOpenBookingCode(notif.bookingCode);
                    }
                  }}
                  className="w-full text-left p-3.5 hover:bg-[var(--surface-2)] transition-colors space-y-1 cursor-pointer"
                  style={{
                    backgroundColor: notif.unread
                      ? 'rgba(255, 127, 107, 0.06)'
                      : 'transparent',
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-extrabold" style={{ color: 'var(--text)' }}>
                      {notif.title}
                    </span>
                    {notif.unread && (
                      <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0 mt-1" />
                    )}
                  </div>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                    {notif.body}
                  </p>
                  {notif.bookingCode && (
                    <span
                      className="inline-block text-[11px] font-bold"
                      style={{ color: 'var(--primary)' }}
                    >
                      {isVi ? `Xem lịch hẹn ${notif.bookingCode} →` : `View ${notif.bookingCode} →`}
                    </span>
                  )}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

