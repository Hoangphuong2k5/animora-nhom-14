import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { Language, UserAccount } from '@/types/animora.type';
import { translations } from '@/data/translations';
import { ROUTES } from '@/constants/config.constant';
import { QUERY_KEYS } from '@/constants/query-keys.constant';
import { ApiError } from '@/services/animora/apiClient';
import {
  getAddressesUser,
  getMeUser,
  logoutUser,
} from '@/services/animora/authApi';
import { mapBackendUserToAccount } from '@/components/auth/shared/authFlowHelpers';
import { clearPendingAuthAction } from '@/utils/pendingAuthAction';
import { clearScopedBuyNowSession } from '@/policies/userCartScope';
import { ToastOptions } from './useAnimoraPreferences';

const PORTAL_BY_ACCOUNT_ROLE: Record<UserAccount['role'], string> = {
  admin: ROUTES.ADMIN,
  manager: ROUTES.MANAGER,
  vet: ROUTES.EXPERT,
  care_staff: ROUTES.EXPERT,
  supplier: '/supplier',
  receptionist: '/receptionist',
  owner: ROUTES.HOME,
};

interface UseAnimoraAuthParams {
  lang: Language;
  isStorageHydrated: boolean;
  addToast: (text: string, options?: ToastOptions) => void;
}

/**
 * Manages live HttpOnly cookie session synchronization (`GET /auth/me` + `GET /users/addresses`)
 * and authentication lifecycle actions with zero demo/localStorage fallbacks.
 */
export function useAnimoraAuth({
  lang,
  addToast,
}: UseAnimoraAuthParams) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [isAuthResolved, setIsAuthResolved] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const syncWithSession = useCallback(async () => {
    setAuthError(null);
    try {
      const me = await getMeUser();
      const mapped = mapBackendUserToAccount(me);
      if (mapped.role === 'owner') {
        try {
          const addresses = await getAddressesUser();
          mapped.addresses = addresses;
        } catch {
          // Keep user authenticated even if addresses endpoint temporarily fails;
          // MyAccountPage / useAccountManagement surfaces address fetch errors directly.
        }
      }
      setCurrentUser(mapped);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 404)) {
        setCurrentUser(null);
      } else {
        setCurrentUser(null);
        setAuthError(
          err instanceof Error
            ? err.message
            : lang === 'vi'
              ? 'Không thể đồng bộ phiên đăng nhập.'
              : 'Unable to verify session.'
        );
      }
    } finally {
      setIsAuthResolved(true);
    }
  }, [lang]);

  const hydrateAuthFromStorage = useCallback(() => {
    // Kept as hydration entry point for AnimoraApp mount; delegates directly to live BE session sync.
    void syncWithSession();
  }, [syncWithSession]);

  useEffect(() => {
    let isCancelled = false;
    const handleSync = (event: Event) => {
      if (isCancelled) return;
      if (
        event instanceof CustomEvent &&
        event.detail &&
        typeof event.detail === 'object' &&
        'source' in event.detail &&
        (event.detail as { source?: string }).source === 'useAnimoraAuth'
      ) {
        return;
      }
      void syncWithSession();
    };
    window.addEventListener('animora_user_sync', handleSync);
    return () => {
      isCancelled = true;
      window.removeEventListener('animora_user_sync', handleSync);
    };
  }, [syncWithSession]);

  const redirectAfterAuth = useCallback(
    (user: UserAccount, skipOwnerRedirect = false) => {
      router.refresh();
      if (typeof window === 'undefined') return;

      const params = new URLSearchParams(window.location.search);
      const continueParam = params.get('continue');
      const safeContinue =
        continueParam &&
        continueParam.startsWith('/') &&
        !continueParam.startsWith('//')
          ? continueParam
          : null;

      if (user.role !== 'owner') {
        clearPendingAuthAction();
        const isReceptionistBooking =
          user.role === 'receptionist' &&
          Boolean(safeContinue && safeContinue.startsWith('/dat-lich'));
        const target = isReceptionistBooking
          ? safeContinue!
          : PORTAL_BY_ACCOUNT_ROLE[user.role] || ROUTES.HOME;
        if (window.location.pathname !== target) {
          router.push(target);
        }
        return;
      }

      if (skipOwnerRedirect) return;

      const isAuthPage =
        window.location.pathname === ROUTES.LOGIN ||
        window.location.pathname === '/login' ||
        window.location.pathname === '/register' ||
        window.location.pathname === '/dang-nhap' ||
        window.location.pathname === '/dang-ky';
      if (isAuthPage) {
        router.push(safeContinue || ROUTES.HOME);
      }
    },
    [router]
  );

  const handleUniversalLogout = useCallback(async () => {
    clearPendingAuthAction();
    clearScopedBuyNowSession();
    try {
      await logoutUser();
    } catch {
      // Proceed to clear client session state even if network fails
    }
    setCurrentUser(null);
    setAuthError(null);
    queryClient.setQueryData(QUERY_KEYS.auth.me, null);
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.cart.all });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('animora_user_sync'));
    }
    addToast(translations[lang].loginModal.logoutToast);
    router.refresh();
  }, [addToast, lang, queryClient, router]);

  const handleLoginSuccess = useCallback(
    (user: UserAccount, options?: { skipOwnerRedirect?: boolean }) => {
      setCurrentUser(user);
      setAuthError(null);
      setIsAuthResolved(true);
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.auth.all });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.cart.all });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('animora_user_sync', {
            detail: { user, source: 'useAnimoraAuth' },
          })
        );
      }
      addToast(
        lang === 'vi'
          ? `Chào mừng ${user.fullName} đã đăng nhập thành công!`
          : `Welcome back ${user.fullName}, logged in successfully!`
      );
      redirectAfterAuth(user, options?.skipOwnerRedirect);
    },
    [addToast, lang, queryClient, redirectAfterAuth]
  );

  const handleRegisterSuccess = useCallback(
    (
      newUser: UserAccount,
      _deduplicate = false,
      options?: { skipOwnerRedirect?: boolean }
    ) => {
      setCurrentUser(newUser);
      setAuthError(null);
      setIsAuthResolved(true);
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.auth.all });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.cart.all });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('animora_user_sync', {
            detail: { user: newUser, source: 'useAnimoraAuth' },
          })
        );
      }
      addToast(
        lang === 'vi'
          ? `Đăng ký thành công! Chào mừng ${newUser.fullName} đến với Animora.`
          : `Account created! Welcome ${newUser.fullName} to Animora.`
      );
      redirectAfterAuth(newUser, options?.skipOwnerRedirect);
    },
    [addToast, lang, queryClient, redirectAfterAuth]
  );

  const handleUpdateUser = useCallback(
    (updatedUser: UserAccount, showToast = true) => {
      setCurrentUser(updatedUser);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('animora_user_sync', {
            detail: { user: updatedUser, source: 'useAnimoraAuth' },
          })
        );
      }
      if (showToast) {
        addToast(
          lang === 'vi'
            ? 'Đã cập nhật thông tin tài khoản thành công!'
            : 'Account profile updated successfully!'
        );
      }
    },
    [addToast, lang]
  );

  const handleResetPasswordSuccess = useCallback(
    (_identifier: string, _newPassword: string, showToast = true) => {
      if (showToast) {
        addToast(
          lang === 'vi'
            ? 'Đặt lại mật khẩu thành công! Bạn có thể đăng nhập ngay.'
            : 'Password reset successfully! You can log in now.'
        );
      }
    },
    [addToast, lang]
  );

  const retryAuthSync = useCallback(() => {
    setIsAuthResolved(false);
    void syncWithSession();
  }, [syncWithSession]);

  return {
    registeredUsers: [] as UserAccount[],
    currentUser,
    isAuthResolved,
    authError,
    retryAuthSync,
    hydrateAuthFromStorage,
    handleUniversalLogout,
    handleLoginSuccess,
    handleRegisterSuccess,
    handleUpdateUser,
    handleResetPasswordSuccess,
  };
}
