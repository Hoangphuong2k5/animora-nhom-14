'use client';

import React from 'react';
import {
  ChevronRight,
  LogOut,
  Mail,
  Phone,
  Sparkles,
  Star,
} from 'lucide-react';
import { Language, UserAccount } from '@/types';

export type AccountSectionId = 'profile' | 'addresses' | 'security';

export interface AccountNavItem {
  id: AccountSectionId;
  label: string;
  sub: string;
  icon: React.ElementType;
  badge?: number;
}

export interface AccountMiniShortcut {
  id: string;
  label: string;
  count: number;
  icon: React.ElementType;
  onClick: () => void;
}

interface AccountSidebarCardProps {
  lang: Language;
  currentUser: UserAccount;
  activeSection: AccountSectionId;
  navItems: AccountNavItem[];
  miniShortcuts: AccountMiniShortcut[];
  pendingServiceReviewsCount: number;
  onSelectSection: (sec: AccountSectionId) => void;
  onOpenPendingReviews: () => void;
  onLogout?: () => void;
}

/** Cột trái trang Tài khoản: thẻ thành viên, lối tắt nhanh, menu điều hướng và đăng xuất. */
export const AccountSidebarCard = ({
  lang,
  currentUser,
  activeSection,
  navItems,
  miniShortcuts,
  pendingServiceReviewsCount,
  onSelectSection,
  onOpenPendingReviews,
  onLogout,
}: AccountSidebarCardProps) => {
  const isVi = lang === 'vi';
  const userInitial = currentUser.fullName
    ? currentUser.fullName.charAt(0).toUpperCase()
    : 'U';

  return (
    <aside className="lg:col-span-4 space-y-5">
      <div
        className="rounded-[28px] border p-5 sm:p-6 shadow-sm space-y-5"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
        }}
      >
        <div className="flex items-center gap-4">
          <div
            className="w-15 h-15 rounded-2xl flex items-center justify-center font-heading text-2xl font-extrabold shadow-sm shrink-0"
            style={{
              backgroundColor: 'var(--primary)',
              color: 'var(--on-primary)',
            }}
          >
            {userInitial}
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold tracking-wide"
              style={{
                backgroundColor: 'var(--bg)',
                color: 'var(--primary)',
              }}
            >
              <Sparkles className="w-3 h-3" />
              <span>{isVi ? 'Thành viên Animora' : 'Animora Member'}</span>
            </div>
            <h2
              className="font-heading text-lg sm:text-xl font-extrabold leading-tight truncate"
              style={{ color: 'var(--primary)' }}
            >
              {currentUser.fullName}
            </h2>
            <div
              className="text-xs truncate flex items-center gap-1.5"
              style={{ color: 'var(--text-muted)' }}
            >
              <Mail className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{currentUser.email}</span>
            </div>
            {currentUser.phone && (
              <div
                className="text-xs truncate flex items-center gap-1.5"
                style={{ color: 'var(--text-muted)' }}
              >
                <Phone className="w-3.5 h-3.5 shrink-0" />
                <span>{currentUser.phone}</span>
              </div>
            )}
          </div>
        </div>

        <div
          className="grid grid-cols-3 gap-2 pt-4 border-t"
          style={{ borderColor: 'var(--border)' }}
        >
          {miniShortcuts.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className="rounded-2xl p-2.5 text-center border transition-all hover:border-[var(--primary)] cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                }}
              >
                <div className="flex items-center justify-center gap-1 mb-0.5">
                  <Icon
                    className="w-3.5 h-3.5"
                    style={{ color: 'var(--primary)' }}
                  />
                  <span
                    className="font-heading text-base font-extrabold leading-none"
                    style={{ color: 'var(--primary)' }}
                  >
                    {item.count}
                  </span>
                </div>
                <span
                  className="block text-[11px] font-bold truncate"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>

        {pendingServiceReviewsCount > 0 && (
          <button
            type="button"
            data-testid="account-pending-reviews-shortcut"
            onClick={onOpenPendingReviews}
            className="w-full rounded-2xl px-3.5 py-2.5 border flex items-center justify-between gap-2 text-left transition-colors hover:border-[var(--primary)] cursor-pointer"
            style={{
              backgroundColor: 'rgba(232, 163, 61, 0.10)',
              borderColor: 'rgba(232, 163, 61, 0.45)',
            }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Star className="w-4 h-4 fill-amber-400 text-amber-500 shrink-0" />
              <span
                className="text-xs font-extrabold truncate"
                style={{ color: 'var(--primary)' }}
              >
                {isVi
                  ? `${pendingServiceReviewsCount} buổi chờ đánh giá Bác sĩ & Chuyên viên`
                  : `${pendingServiceReviewsCount} visits awaiting rating`}
              </span>
            </div>
            <ChevronRight
              className="w-4 h-4 shrink-0"
              style={{ color: 'var(--primary)' }}
            />
          </button>
        )}

        <div
          className="space-y-1.5 pt-3 border-t"
          style={{ borderColor: 'var(--border)' }}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`account-tab-${item.id}`}
                onClick={() => onSelectSection(item.id)}
                className="w-full rounded-2xl p-3.5 flex items-center justify-between gap-3 text-left transition-all cursor-pointer"
                style={{
                  backgroundColor: isActive ? 'var(--primary)' : 'transparent',
                  color: isActive ? 'var(--on-primary)' : 'var(--text)',
                }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: isActive
                        ? 'color-mix(in srgb, var(--on-primary) 14%, transparent)'
                        : 'var(--bg)',
                      color: isActive ? 'var(--on-primary)' : 'var(--primary)',
                    }}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-extrabold truncate">
                      {item.label}
                    </div>
                    <div
                      className="text-[11px] truncate"
                      style={{
                        color: isActive
                          ? 'var(--on-primary)'
                          : 'var(--text-muted)',
                        opacity: isActive ? 0.8 : 1,
                      }}
                    >
                      {item.sub}
                    </div>
                  </div>
                </div>

                {typeof item.badge === 'number' && (
                  <span
                    className="px-2 py-0.5 rounded-full text-[11px] font-extrabold shrink-0"
                    style={{
                      backgroundColor: isActive
                        ? 'color-mix(in srgb, var(--on-primary) 16%, transparent)'
                        : 'var(--bg)',
                      color: isActive ? 'var(--on-primary)' : 'var(--primary)',
                    }}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {onLogout && (
          <div
            className="pt-3 border-t"
            style={{ borderColor: 'var(--border)' }}
          >
            <button
              type="button"
              data-testid="my-account-logout-btn"
              onClick={onLogout}
              className="w-full rounded-2xl px-4 py-3 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 border border-rose-500/30 text-rose-700 dark:text-rose-300 bg-rose-500/8 hover:bg-rose-500/15 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>{isVi ? 'Đăng xuất tài khoản' : 'Sign out'}</span>
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};
