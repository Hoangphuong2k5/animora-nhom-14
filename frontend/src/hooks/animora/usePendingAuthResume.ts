import { useCallback, useEffect, useRef } from 'react';
import type { Language, PageId, UserAccount } from '@/types/animora.type';
import { resolveServiceBySlugOrName } from '@/data/serviceBookingData';
import {
  buildAuthUrlWithContinue,
  clearPendingAuthAction,
  consumePendingAuthAction,
  readPendingAuthAction,
  resolveContinueUrlFromSearch,
  sanitizeInternalUrl,
  savePendingAuthAction,
  type PendingAddToCartAction,
  type PendingBuyNowAction,
} from '@/utils/pendingAuthAction';
import type { ToastOptions } from './useAnimoraPreferences';

export const PROTECTED_GUEST_PATHS: Partial<Record<PageId, string>> = {
  booking: '/dat-lich',
  cart: '/gio-hang',
  checkout: '/thanh-toan',
  'my-bookings': '/lich-hen',
  'my-orders': '/don-hang',
  'pet-profiles': '/ho-so-thu-cung',
  account: '/tai-khoan',
};

const PROTECTED_PAGE_LABELS: Partial<Record<PageId, { vi: string; en: string }>> = {
  booking: { vi: 'Đặt lịch hẹn', en: 'Appointment booking' },
  cart: { vi: 'Giỏ hàng', en: 'Cart' },
  checkout: { vi: 'Thanh toán đơn hàng', en: 'Checkout' },
  'my-bookings': { vi: 'Lịch hẹn của tôi', en: 'My bookings' },
  'my-orders': { vi: 'Đơn hàng của tôi', en: 'My orders' },
  'pet-profiles': { vi: 'Hồ sơ thú cưng', en: 'Pet profiles' },
  account: { vi: 'Tài khoản của tôi', en: 'My account' },
};

interface UsePendingAuthResumeParams {
  lang: Language;
  activePage: PageId;
  currentUser: UserAccount | null;
  isStorageHydrated: boolean;
  isAuthResolved: boolean;
  returnPageAfterAuth: PageId | null;
  setReturnPageAfterAuth: (page: PageId | null) => void;
  setPreFilledService: (service: string) => void;
  setIsCartOpen: (open: boolean) => void;
  handleNavigate: (page: PageId) => void;
  handleNavigateCustomUrl: (path: string) => void;
  handleOpenBookingPage: (serviceSlugOrName?: string) => void;
  handleMergeCartOnUserLogin: (user: UserAccount) => void;
  resumePendingAddToCart: (user: UserAccount, action: PendingAddToCartAction) => void;
  resumePendingBuyNow: (user: UserAccount, action: PendingBuyNowAction) => void;
  addToast: (text: string, options?: ToastOptions) => void;
}

/**
 * Tập trung toàn bộ guest guards, Reactive Client Guard và bộ điều phối
 * tiếp tục thực thi sự kiện sau khi khách đăng nhập/đăng ký thành công.
 */
export function usePendingAuthResume({
  lang,
  activePage,
  currentUser,
  isStorageHydrated,
  isAuthResolved,
  returnPageAfterAuth,
  setReturnPageAfterAuth,
  setPreFilledService,
  setIsCartOpen,
  handleNavigate,
  handleNavigateCustomUrl,
  handleOpenBookingPage,
  handleMergeCartOnUserLogin,
  resumePendingAddToCart,
  resumePendingBuyNow,
  addToast,
}: UsePendingAuthResumeParams) {
  const isResumingRef = useRef(false);

  const handleGuardedNavigate = useCallback(
    (page: PageId) => {
      const protectedPath = PROTECTED_GUEST_PATHS[page];
      if (!currentUser && protectedPath) {
        if (page === 'booking') {
          savePendingAuthAction({ type: 'book_service', targetUrl: '/dat-lich' });
        } else if (page === 'cart') {
          savePendingAuthAction({ type: 'open_cart', targetUrl: '/gio-hang' });
        } else {
          const labels = PROTECTED_PAGE_LABELS[page];
          savePendingAuthAction({
            type: 'navigate',
            targetUrl: protectedPath,
            labelVi: labels?.vi,
            labelEn: labels?.en,
          });
        }
        addToast(
          lang === 'vi'
            ? 'Vui lòng đăng nhập để sử dụng chức năng này.'
            : 'Please sign in to access this feature.'
        );
        setReturnPageAfterAuth(page);
        handleNavigateCustomUrl(
          buildAuthUrlWithContinue('/dang-nhap', protectedPath)
        );
        return;
      }
      handleNavigate(page);
    },
    [
      addToast,
      currentUser,
      handleNavigate,
      handleNavigateCustomUrl,
      lang,
      setReturnPageAfterAuth,
    ]
  );

  const handleGuardedOpenBookingPage = useCallback(
    (serviceSlugOrName?: string) => {
      if (!currentUser) {
        let targetUrl = '/dat-lich';
        let serviceSlug: string | undefined;
        let serviceName: string | undefined;
        let serviceNameEn: string | undefined;

        if (serviceSlugOrName && serviceSlugOrName.trim()) {
          const resolved = resolveServiceBySlugOrName(serviceSlugOrName);
          serviceSlug = resolved.slug;
          serviceName = resolved.name.vi;
          serviceNameEn = resolved.name.en;
          targetUrl = `/dat-lich?service=${encodeURIComponent(resolved.slug)}`;
        }

        savePendingAuthAction({
          type: 'book_service',
          serviceSlug,
          serviceName,
          serviceNameEn,
          targetUrl,
        });
        addToast(
          lang === 'vi'
            ? 'Vui lòng đăng nhập để đặt lịch hẹn tại Animora.'
            : 'Please sign in to book an appointment at Animora.'
        );
        setReturnPageAfterAuth('booking');
        handleNavigateCustomUrl(buildAuthUrlWithContinue('/dang-nhap', targetUrl));
        return;
      }
      handleOpenBookingPage(serviceSlugOrName);
    },
    [
      addToast,
      currentUser,
      handleNavigateCustomUrl,
      handleOpenBookingPage,
      lang,
      setReturnPageAfterAuth,
    ]
  );

  const handleGuardedOpenCart = useCallback(() => {
    if (activePage === 'checkout') {
      setIsCartOpen(false);
      return;
    }
    if (!currentUser) {
      setIsCartOpen(false);
      savePendingAuthAction({ type: 'open_cart', targetUrl: '/gio-hang' });
      addToast(
        lang === 'vi'
          ? 'Vui lòng đăng nhập để xem giỏ hàng.'
          : 'Please sign in to view your cart.'
      );
      setReturnPageAfterAuth('cart');
      handleNavigateCustomUrl(buildAuthUrlWithContinue('/dang-nhap', '/gio-hang'));
      return;
    }
    setIsCartOpen(true);
  }, [
    activePage,
    addToast,
    currentUser,
    handleNavigateCustomUrl,
    lang,
    setIsCartOpen,
    setReturnPageAfterAuth,
  ]);

  const handleOpenAuthForProtectedPage = useCallback(
    (
      page: PageId,
      authMode: 'login' | 'register' = 'login',
      customTargetUrl?: string
    ) => {
      const targetUrl =
        sanitizeInternalUrl(customTargetUrl) || PROTECTED_GUEST_PATHS[page] || '/';
      const labels = PROTECTED_PAGE_LABELS[page];
      if (page === 'booking') {
        savePendingAuthAction({ type: 'book_service', targetUrl });
      } else if (page === 'cart') {
        savePendingAuthAction({ type: 'open_cart', targetUrl });
      } else {
        savePendingAuthAction({
          type: 'navigate',
          targetUrl,
          labelVi: labels?.vi,
          labelEn: labels?.en,
        });
      }
      setReturnPageAfterAuth(page);
      handleNavigateCustomUrl(
        buildAuthUrlWithContinue(
          authMode === 'register' ? '/dang-ky' : '/dang-nhap',
          targetUrl
        )
      );
    },
    [handleNavigateCustomUrl, setReturnPageAfterAuth]
  );

  const handleOpenAuthFromNavbar = useCallback(
    (authMode: 'login' | 'register') => {
      clearPendingAuthAction();
      const authPath = authMode === 'register' ? '/dang-ky' : '/dang-nhap';
      if (typeof window !== 'undefined') {
        const currentUrl = sanitizeInternalUrl(
          `${window.location.pathname}${window.location.search}`
        );
        if (currentUrl && currentUrl !== '/') {
          handleNavigateCustomUrl(buildAuthUrlWithContinue(authPath, currentUrl));
          return;
        }
      }
      handleNavigate(authMode);
    },
    [handleNavigate, handleNavigateCustomUrl]
  );

  // Reactive Client Guard: chặn Guest vào trực tiếp URL bảo vệ hoặc popstate
  useEffect(() => {
    if (!isStorageHydrated || !isAuthResolved) return;
    const protectedPath = PROTECTED_GUEST_PATHS[activePage];
    if (!currentUser && protectedPath) {
      const continueTarget =
        typeof window !== 'undefined' &&
        window.location.pathname.startsWith(protectedPath)
          ? `${window.location.pathname}${window.location.search}`
          : protectedPath;

      if (!readPendingAuthAction()) {
        if (activePage === 'booking') {
          const params = new URLSearchParams(
            typeof window !== 'undefined' ? window.location.search : ''
          );
          const rawService = params.get('service');
          const resolved = rawService ? resolveServiceBySlugOrName(rawService) : null;
          savePendingAuthAction({
            type: 'book_service',
            serviceSlug: resolved?.slug,
            serviceName: resolved?.name.vi,
            serviceNameEn: resolved?.name.en,
            targetUrl: continueTarget,
          });
        } else if (activePage === 'cart') {
          savePendingAuthAction({ type: 'open_cart', targetUrl: continueTarget });
        } else {
          const labels = PROTECTED_PAGE_LABELS[activePage];
          savePendingAuthAction({
            type: 'navigate',
            targetUrl: continueTarget,
            labelVi: labels?.vi,
            labelEn: labels?.en,
          });
        }
      }

      setReturnPageAfterAuth(activePage);
      handleNavigateCustomUrl(
        buildAuthUrlWithContinue('/dang-nhap', continueTarget)
      );
    }
  }, [
    activePage,
    currentUser,
    handleNavigateCustomUrl,
    isAuthResolved,
    isStorageHydrated,
    setReturnPageAfterAuth,
  ]);

  const resumeAfterOwnerAuth = useCallback(
    (user: UserAccount) => {
      if (isResumingRef.current) return;
      isResumingRef.current = true;
      try {
        if (user.role !== 'owner') {
          clearPendingAuthAction();
          setReturnPageAfterAuth(null);
          return;
        }

        const pendingAction = consumePendingAuthAction();
        setReturnPageAfterAuth(null);

        if (pendingAction) {
          switch (pendingAction.type) {
            case 'add_to_cart':
              resumePendingAddToCart(user, pendingAction);
              return;
            case 'buy_now':
              resumePendingBuyNow(user, pendingAction);
              return;
            case 'book_service': {
              handleMergeCartOnUserLogin(user);
              if (pendingAction.serviceName || pendingAction.serviceSlug) {
                setPreFilledService(
                  pendingAction.serviceName || pendingAction.serviceSlug || ''
                );
              }
              handleNavigateCustomUrl(pendingAction.targetUrl);
              const srvLabel =
                lang === 'en' && pendingAction.serviceNameEn
                  ? pendingAction.serviceNameEn
                  : pendingAction.serviceName;
              if (srvLabel) {
                addToast(
                  lang === 'vi'
                    ? `Tiếp tục đặt lịch dịch vụ "${srvLabel}".`
                    : `Continuing your "${srvLabel}" booking.`
                );
              }
              return;
            }
            case 'open_cart':
              handleMergeCartOnUserLogin(user);
              handleNavigateCustomUrl(pendingAction.targetUrl);
              return;
            case 'navigate':
              handleMergeCartOnUserLogin(user);
              handleNavigateCustomUrl(pendingAction.targetUrl);
              return;
          }
        }

        handleMergeCartOnUserLogin(user);
        const urlContinue =
          typeof window !== 'undefined'
            ? resolveContinueUrlFromSearch(window.location.search)
            : null;
        if (urlContinue) {
          handleNavigateCustomUrl(urlContinue);
          return;
        }
        if (returnPageAfterAuth && returnPageAfterAuth !== 'login' && returnPageAfterAuth !== 'register') {
          handleNavigate(returnPageAfterAuth);
          return;
        }
        if (activePage === 'login' || activePage === 'register') {
          handleNavigate('home');
        }
      } finally {
        queueMicrotask(() => {
          isResumingRef.current = false;
        });
      }
    },
    [
      activePage,
      addToast,
      handleMergeCartOnUserLogin,
      handleNavigate,
      handleNavigateCustomUrl,
      lang,
      resumePendingAddToCart,
      resumePendingBuyNow,
      returnPageAfterAuth,
      setPreFilledService,
      setReturnPageAfterAuth,
    ]
  );

  // Fallback khi user đăng nhập từ nguồn ngoài AuthPage (vd: /login hoặc DevRoleSwitcher)
  useEffect(() => {
    if (!isStorageHydrated || !isAuthResolved) return;
    if (!currentUser || currentUser.role !== 'owner') return;
    if (!readPendingAuthAction()) return;
    resumeAfterOwnerAuth(currentUser);
  }, [currentUser, isAuthResolved, isStorageHydrated, resumeAfterOwnerAuth]);

  return {
    handleGuardedNavigate,
    handleGuardedOpenBookingPage,
    handleGuardedOpenCart,
    handleOpenAuthForProtectedPage,
    handleOpenAuthFromNavbar,
    resumeAfterOwnerAuth,
  };
}

