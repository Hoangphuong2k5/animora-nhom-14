'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck,
  KeyRound,
  MapPin,
  Package,
  PawPrint,
  User,
} from 'lucide-react';
import { Booking, Language, PageId, Pet, UserAccount } from '@/types';
import { cleanBookingPhoneDigits } from '@/data/serviceBookingData';
import { ORDERS_SYNC_EVENT } from '@/sync/orderSync';
import { API_MUTATION_SYNC_EVENT } from '@/services/animora/apiClient';
import { fetchMyOrdersApi } from '@/services/animora/orderApi';
import type { CustomerOrder } from '@/types/order.type';
import { evaluateCustomerViolationStatus } from '@/data/receptionist/violationOps';
import { CustomerViolationStatusCard } from '@/components/booking/shared/CustomerViolationStatusCard';
import { splitBookingsForReviews } from '@/utils/bookingHistoryUtils';
import { useAccountManagement } from './shared/useAccountManagement';
import { AuthFeedbackBanners } from './shared/AuthFeedbackBanners';
import { AccountAddressesTab } from './shared/AccountAddressesTab';
import {
  AccountSidebarCard,
  type AccountMiniShortcut,
  type AccountNavItem,
  type AccountSectionId,
} from './account/AccountSidebarCard';
import { AccountProfileSection } from './account/AccountProfileSection';
import { AccountSecuritySection } from './account/AccountSecuritySection';

interface MyAccountPageProps {
  lang: Language;
  currentUser: UserAccount | null;
  pets: Pet[];
  bookings: Booking[];
  onUpdateUser: (updatedUser: UserAccount) => void;
  onLogout?: () => void;
  onNavigate: (page: PageId) => void;
  onNavigateUrl?: (path: string) => void;
  onShowToast?: (text: string) => void;
}

export const MyAccountPage = ({
  lang,
  currentUser,
  pets,
  bookings,
  onUpdateUser,
  onLogout,
  onNavigate,
  onNavigateUrl,
  onShowToast,
}: MyAccountPageProps) => {
  const isVi = lang === 'vi';

  const [activeSection, setActiveSection] = useState<AccountSectionId>('profile');
  const [errorMsg, setErrorMsg] = useState('');
  const [successBanner, setSuccessBanner] = useState('');
  const [userOrders, setUserOrders] = useState<CustomerOrder[]>([]);

  const accountMgmt = useAccountManagement({
    lang,
    currentUser,
    onUpdateUser: (updated) => {
      onUpdateUser(updated);
      onShowToast?.(
        isVi
          ? 'Đã lưu thông tin tài khoản thành công!'
          : 'Account information saved successfully!'
      );
    },
    onRequireRelogin: () => {
      onLogout?.();
      onNavigate('login');
    },
    setErrorMsg,
    setSuccessBanner,
  });

  useEffect(() => {
    if (!currentUser || currentUser.role !== 'owner') {
      return;
    }
    let cancelled = false;
    const syncOrders = async () => {
      try {
        const liveOrders = await fetchMyOrdersApi();
        if (!cancelled) {
          setUserOrders(liveOrders);
        }
      } catch {
        // Keep current orders snapshot if network temporarily fails
      }
    };
    void syncOrders();
    window.addEventListener(ORDERS_SYNC_EVENT, syncOrders);
    window.addEventListener(API_MUTATION_SYNC_EVENT, syncOrders);
    return () => {
      cancelled = true;
      window.removeEventListener(ORDERS_SYNC_EVENT, syncOrders);
      window.removeEventListener(API_MUTATION_SYNC_EVENT, syncOrders);
    };
  }, [currentUser]);

  const userBookings = useMemo(() => {
    if (!currentUser) return [];
    const userPhone = cleanBookingPhoneDigits(currentUser.phone || '');
    const userEmail = (currentUser.email || '').trim().toLowerCase();
    return bookings.filter((b) => {
      if (b.userId && b.userId === currentUser.id) return true;
      if (userPhone && cleanBookingPhoneDigits(b.phone || '') === userPhone) {
        return true;
      }
      if (userEmail && (b.email || '').trim().toLowerCase() === userEmail) {
        return true;
      }
      return false;
    });
  }, [bookings, currentUser]);

  const pendingServiceReviewsCount = useMemo(
    () => splitBookingsForReviews(userBookings).pending.length,
    [userBookings]
  );

  const handleSelectSection = (sec: AccountSectionId) => {
    setErrorMsg('');
    setSuccessBanner('');
    setActiveSection(sec);
    accountMgmt.setAccountTab(sec);
  };

  if (!currentUser) {
    return (
      <div
        data-testid="page-account"
        className="min-h-screen pt-28 pb-20 shared-container flex items-center justify-center"
      >
        <div
          className="max-w-md w-full rounded-[28px] border p-8 text-center shadow-lg space-y-4"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
          }}
        >
          <div
            className="w-14 h-14 rounded-2xl mx-auto flex items-center justify-center shadow-sm"
            style={{
              backgroundColor: 'var(--primary)',
              color: 'var(--on-primary)',
            }}
          >
            <User className="w-7 h-7" />
          </div>
          <h1
            className="font-heading text-2xl font-extrabold"
            style={{ color: 'var(--primary)' }}
          >
            {isVi ? 'Tài khoản của tôi' : 'My Account'}
          </h1>
          <p
            className="text-sm leading-relaxed"
            style={{ color: 'var(--text-muted)' }}
          >
            {isVi
              ? 'Vui lòng đăng nhập để quản lý hồ sơ cá nhân, sổ địa chỉ nhận hàng và bảo mật tài khoản tại Animora.'
              : 'Please sign in to manage your profile, shipping addresses, and account security at Animora.'}
          </p>
          <div className="pt-2 flex flex-col sm:flex-row gap-3 justify-center">
            <button
              type="button"
              onClick={() => onNavigate('login')}
              className="btn-primary px-6 py-3 rounded-full text-xs font-extrabold cursor-pointer"
            >
              {isVi ? 'Đăng nhập ngay' : 'Sign In Now'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="px-6 py-3 rounded-full text-xs font-bold border cursor-pointer"
              style={{
                borderColor: 'var(--border)',
                color: 'var(--text)',
              }}
            >
              {isVi ? 'Về trang chủ' : 'Back to Home'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isOAuthAccount = Boolean(
    currentUser.isOAuth && currentUser.hasPassword === false
  );
  const violationAssessment = evaluateCustomerViolationStatus(
    currentUser.phone || '',
    bookings
  );

  const navItems: AccountNavItem[] = [
    {
      id: 'profile',
      label: isVi ? 'Hồ sơ cá nhân' : 'Personal Profile',
      sub: isVi ? 'Họ tên, email & số điện thoại' : 'Name, email & phone number',
      icon: User,
    },
    {
      id: 'addresses',
      label: isVi ? 'Sổ địa chỉ nhận hàng' : 'Shipping Addresses',
      sub: isVi ? 'Địa chỉ giao hàng mặc định' : 'Default delivery addresses',
      icon: MapPin,
      badge: currentUser.addresses.length,
    },
    {
      id: 'security',
      label: isVi ? 'Đổi mật khẩu & Bảo mật' : 'Password & Security',
      sub: isVi ? 'Cập nhật mật khẩu tài khoản' : 'Update account password',
      icon: KeyRound,
    },
  ];

  const effectiveUserOrders = currentUser.role === 'owner' ? userOrders : [];

  const miniShortcuts: AccountMiniShortcut[] = [
    {
      id: 'orders',
      label: isVi ? 'Đơn hàng' : 'Orders',
      count: effectiveUserOrders.length,
      icon: Package,
      onClick: () => onNavigate('my-orders'),
    },
    {
      id: 'bookings',
      label: isVi ? 'Lịch hẹn' : 'Bookings',
      count: userBookings.length,
      icon: CalendarCheck,
      onClick: () => onNavigate('my-bookings'),
    },
    {
      id: 'pets',
      label: isVi ? 'Thú cưng' : 'Pets',
      count: pets.length,
      icon: PawPrint,
      onClick: () => onNavigate('pet-profiles'),
    },
  ];

  return (
    <div
      data-testid="page-account"
      className="min-h-screen pt-24 sm:pt-28 pb-24 shared-container space-y-8"
    >
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2.5 max-w-2xl">
          <span
            className="block uppercase font-bold"
            style={{
              fontFamily: 'var(--font-body)',
              fontSize: '13px',
              fontWeight: 700,
              letterSpacing: '0.12em',
              color: 'var(--primary)',
            }}
          >
            {isVi ? 'TÀI KHOẢN CÁ NHÂN' : 'MY ACCOUNT'}
          </span>
          <h1
            data-testid="my-account-title"
            className="font-heading font-extrabold leading-[1.14] tracking-[-0.02em]"
            style={{
              fontSize: 'clamp(32px, 4vw, 48px)',
              color: 'var(--primary)',
            }}
          >
            {isVi ? 'Tài khoản của tôi' : 'My Account'}
          </h1>
          <p
            className="text-[17px] sm:text-[18px] leading-relaxed font-normal"
            style={{ color: 'var(--text-muted)' }}
          >
            {isVi
              ? 'Quản lý thông tin liên hệ, sổ địa chỉ nhận hàng và bảo mật tài khoản của bạn.'
              : 'Manage your contact details, shipping address book, and account security.'}
          </p>
        </div>
      </header>

      <CustomerViolationStatusCard lang={lang} assessment={violationAssessment} />

      <div
        data-testid="account-screen"
        className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start"
      >
        <AccountSidebarCard
          lang={lang}
          currentUser={currentUser}
          activeSection={activeSection}
          navItems={navItems}
          miniShortcuts={miniShortcuts}
          pendingServiceReviewsCount={pendingServiceReviewsCount}
          onSelectSection={handleSelectSection}
          onOpenPendingReviews={() => {
            if (onNavigateUrl) {
              onNavigateUrl('/lich-hen?tab=reviews');
            } else {
              onNavigate('my-bookings');
            }
          }}
          onLogout={onLogout}
        />

        <section
          className="lg:col-span-8 rounded-[28px] border p-6 sm:p-8 shadow-sm space-y-6"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
          }}
        >
          <AuthFeedbackBanners
            errorMsg={errorMsg}
            successBanner={successBanner}
          />

          {activeSection === 'profile' && (
            <AccountProfileSection
              lang={lang}
              isOAuthAccount={isOAuthAccount}
              editName={accountMgmt.editName}
              setEditName={accountMgmt.setEditName}
              editPhone={accountMgmt.editPhone}
              setEditPhone={accountMgmt.setEditPhone}
              editEmail={accountMgmt.editEmail}
              isSavingProfile={accountMgmt.isSavingProfile}
              onSaveProfile={accountMgmt.handleSaveProfile}
            />
          )}

          {activeSection === 'addresses' && (
            <AccountAddressesTab
              variant="page"
              lang={lang}
              addresses={currentUser.addresses}
              showAddAddress={accountMgmt.showAddAddress}
              setShowAddAddress={accountMgmt.setShowAddAddress}
              addrLabel={accountMgmt.addrLabel}
              setAddrLabel={accountMgmt.setAddrLabel}
              addrRecipient={accountMgmt.addrRecipient}
              setAddrRecipient={accountMgmt.setAddrRecipient}
              addrPhone={accountMgmt.addrPhone}
              setAddrPhone={accountMgmt.setAddrPhone}
              addrLine={accountMgmt.addrLine}
              setAddrLine={accountMgmt.setAddrLine}
              addrWard={accountMgmt.addrWard}
              setAddrWard={accountMgmt.setAddrWard}
              addrDistrict={accountMgmt.addrDistrict}
              setAddrDistrict={accountMgmt.setAddrDistrict}
              addrCity={accountMgmt.addrCity}
              setAddrCity={accountMgmt.setAddrCity}
              isLoadingAddresses={accountMgmt.isLoadingAddresses}
              isMutatingAddress={accountMgmt.isMutatingAddress}
              addressesError={accountMgmt.addressesError}
              onRetryAddresses={accountMgmt.handleRetryAddresses}
              onAddAddress={accountMgmt.handleAddAddress}
              onSetDefaultAddress={accountMgmt.handleSetDefaultAddress}
              onDeleteAddress={accountMgmt.handleDeleteAddress}
            />
          )}

          {activeSection === 'security' && (
            <AccountSecuritySection
              lang={lang}
              isOAuthAccount={isOAuthAccount}
              currentPassInput={accountMgmt.currentPassInput}
              setCurrentPassInput={accountMgmt.setCurrentPassInput}
              newPassInput={accountMgmt.newPassInput}
              setNewPassInput={accountMgmt.setNewPassInput}
              confirmNewPassInput={accountMgmt.confirmNewPassInput}
              setConfirmNewPassInput={accountMgmt.setConfirmNewPassInput}
              isChangingPassword={accountMgmt.isChangingPassword}
              onChangePassword={accountMgmt.handleChangePassword}
            />
          )}
        </section>
      </div>
    </div>
  );
};
