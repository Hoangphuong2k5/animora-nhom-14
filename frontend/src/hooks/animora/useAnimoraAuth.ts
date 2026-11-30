import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Language, UserAccount } from '@/types/animora.type';
import { translations } from '@/data/translations';
import { devGetSessionInfoAction, devLogoutAction } from '@/actions/auth.action';
import { ROUTES } from '@/constants/config.constant';
import { getMeUser, logoutUser } from '@/services/animora/authApi';
import {
  findCustomerByPhone,
  normalizeVietnamPhone,
} from '@/data/receptionist/customerPetOps';
import {
  dispatchReceptionistSync,
  loadWalkInCustomers,
  loadWalkInPets,
  saveWalkInCustomers,
} from '@/data/receptionist/storage';
import {
  type PetProfileEntity,
} from '@/data/petProfilesData';
import {
  CUSTOMER_DIRECTORY_SYNC_EVENT,
  PET_SYNC_EVENT,
} from '@/utils/clinicalSync';
import {
  ADMIN_USERS_SYNC_EVENT,
  checkAccountLockStatus,
} from '@/utils/userAccountPolicy';
import { mapBackendUserToAccount } from '@/components/auth/shared/authFlowHelpers';
import {
  safeGetStorage,
  safeRemoveStorage,
  safeSetStorage,
} from '@/utils/cartLogic';
import { clearPendingAuthAction } from '@/utils/pendingAuthAction';
import { clearScopedBuyNowSession } from '@/utils/userCartScope';
import {
  getScopedPetProfilesStorageKey,
  getScopedPetsStorageKey,
} from '@/utils/petOwnerScope';
import { ToastOptions } from './useAnimoraPreferences';

function mapSessionRoleToAccountRole(
  role: string,
  expertType?: string
): UserAccount['role'] {
  switch (role) {
    case 'admin':
      return 'admin';
    case 'manager':
      return 'manager';
    case 'expert':
      return expertType === 'vet' ? 'vet' : 'care_staff';
    case 'supplier':
      return 'supplier';
    case 'receptionist':
      return 'receptionist';
    default:
      return 'owner';
  }
}

const PORTAL_BY_ACCOUNT_ROLE: Record<UserAccount['role'], string> = {
  admin: ROUTES.ADMIN,
  manager: ROUTES.MANAGER,
  vet: ROUTES.EXPERT,
  care_staff: ROUTES.EXPERT,
  supplier: '/supplier',
  receptionist: '/receptionist',
  owner: ROUTES.HOME,
};

export const DEFAULT_DEMO_USER: UserAccount = {
  id: 'user-demo-owner',
  fullName: 'Phan Thị Đinh Thùy',
  email: 'phanthidinhthuy6@gmail.com',
  phone: '0337203332',
  passwordHash: '123456',
  role: 'owner',
  createdAt: '2026-01-15',
  addresses: [
    {
      id: 'addr-demo-1',
      label: 'Nhà riêng',
      recipientName: 'Phan Thị Đinh Thùy',
      phone: '0337203332',
      addressLine: '128 Nguyễn Trãi, Phường Bến Thành, Quận 1, TP. Hồ Chí Minh',
      isDefault: true,
    },
  ],
};

export const SECONDARY_DEMO_USER: UserAccount = {
  id: 'user-demo-minhanh',
  fullName: 'Nguyễn Minh Anh',
  email: 'minhanh@animora.vn',
  phone: '0901234567',
  passwordHash: '123456',
  role: 'owner',
  createdAt: '2026-01-15',
  addresses: [],
};

interface UseAnimoraAuthParams {
  lang: Language;
  isStorageHydrated: boolean;
  addToast: (text: string, options?: ToastOptions) => void;
}

/**
 * Manages registered demo users, currentUser persistence,
 * HttpOnly session cookie synchronization, and auth actions.
 */
export function useAnimoraAuth({
  lang,
  isStorageHydrated,
  addToast,
}: UseAnimoraAuthParams) {
  const router = useRouter();
  const [registeredUsers, setRegisteredUsers] = useState<UserAccount[]>([
    DEFAULT_DEMO_USER,
    SECONDARY_DEMO_USER,
  ]);
  const isInitialMountUserRef = useRef(true);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [isAuthResolved, setIsAuthResolved] = useState(false);

  const hydrateAuthFromStorage = useCallback(() => {
    setRegisteredUsers(
      safeGetStorage<UserAccount[]>('animora_users_v2', [
        DEFAULT_DEMO_USER,
        SECONDARY_DEMO_USER,
      ])
    );
    const saved = safeGetStorage<UserAccount | null>('animora_current_user', null);
    if (saved) {
      setCurrentUser(saved);
    }
  }, []);

  useEffect(() => {
    if (!isStorageHydrated) return;
    safeSetStorage('animora_users_v2', registeredUsers);
  }, [registeredUsers, isStorageHydrated]);

  useEffect(() => {
    if (isInitialMountUserRef.current) {
      isInitialMountUserRef.current = false;
      return;
    }
    if (currentUser) {
      safeSetStorage('animora_current_user', currentUser);
    } else {
      safeRemoveStorage('animora_current_user');
    }
  }, [currentUser]);

  useEffect(() => {
    let isCancelled = false;
    const syncWithSession = async () => {
      try {
        // 1. Ưu tiên nạp hồ sơ & sổ địa chỉ thật từ Backend qua apiClient (tự động xử lý refresh token)
        try {
          const me = await getMeUser();
          if (isCancelled) return;
          if (me) {
            const syncedUser = mapBackendUserToAccount(me);
            setCurrentUser(syncedUser);
            safeSetStorage('animora_current_user', syncedUser);
            return;
          }
        } catch {
          // Chưa có phiên Backend hoặc đang chạy Dev Mode offline -> kiểm tra Dev Session
        }

        const session = await devGetSessionInfoAction();
        if (isCancelled) return;
        if (session.isLoggedIn && session.role !== 'guest') {
          const mappedRole: UserAccount['role'] = mapSessionRoleToAccountRole(
            session.role,
            session.expertType
          );
          const mappedId = session.id
            ? String(session.id)
            : mappedRole === 'admin'
            ? 'admin-root'
            : mappedRole === 'manager'
            ? 'manager-root'
            : mappedRole === 'vet'
            ? 'exp-vet-01'
            : mappedRole === 'care_staff'
            ? 'exp-spa-01'
            : mappedRole === 'supplier'
            ? 'sup-01'
            : mappedRole === 'receptionist'
            ? 'rec-01'
            : 'user-demo';
          const sessionEmail =
            session.email ||
            (mappedRole === 'admin'
              ? 'admin@animora.vn'
              : mappedRole === 'manager'
              ? 'manager@animora.vn'
              : 'user@animora.vn');
          const cachedLocal = safeGetStorage<UserAccount | null>(
            'animora_current_user',
            null
          );
          const reuseCachedDetails =
            cachedLocal &&
            cachedLocal.email?.toLowerCase() === sessionEmail.toLowerCase();

          const syncedUser: UserAccount = {
            id: mappedId,
            fullName:
              session.fullName ||
              (reuseCachedDetails ? cachedLocal.fullName : '') ||
              (mappedRole === 'admin'
                ? 'Animora Administrator'
                : mappedRole === 'manager'
                ? 'Animora Manager'
                : mappedRole === 'vet'
                ? 'Bác sĩ Thú y Animora'
                : 'Animora User'),
            email: sessionEmail,
            phone: reuseCachedDetails ? cachedLocal.phone : '0900000000',
            passwordHash: reuseCachedDetails ? cachedLocal.passwordHash : '123456',
            role: mappedRole,
            createdAt: reuseCachedDetails ? cachedLocal.createdAt : '2026-01-01',
            addresses: reuseCachedDetails ? cachedLocal.addresses : [],
          };
          setCurrentUser(syncedUser);
          safeSetStorage('animora_current_user', syncedUser);
          return;
        }

        const saved = safeGetStorage<UserAccount | null>(
          'animora_current_user',
          null
        );
        if (!saved) {
          setCurrentUser(null);
        }
      } catch {
        // Fallback
      } finally {
        if (!isCancelled) {
          setIsAuthResolved(true);
        }
      }
    };

    syncWithSession();
    const enforceLockOnActiveSession = () => {
      const saved = safeGetStorage<UserAccount | null>('animora_current_user', null);
      if (!saved) return;
      const lockCheck = checkAccountLockStatus({
        email: saved.email,
        phone: saved.phone,
      });
      if (lockCheck.locked) {
        setCurrentUser(null);
        safeRemoveStorage('animora_current_user');
        window.dispatchEvent(new Event('animora_user_sync'));
        addToast(lockCheck.reason || 'Tài khoản đã bị Quản trị viên tạm khóa.');
      }
    };
    window.addEventListener('animora_user_sync', syncWithSession);
    window.addEventListener(ADMIN_USERS_SYNC_EVENT, enforceLockOnActiveSession);
    window.addEventListener(
      CUSTOMER_DIRECTORY_SYNC_EVENT,
      enforceLockOnActiveSession
    );
    return () => {
      isCancelled = true;
      window.removeEventListener('animora_user_sync', syncWithSession);
      window.removeEventListener(ADMIN_USERS_SYNC_EVENT, enforceLockOnActiveSession);
      window.removeEventListener(
        CUSTOMER_DIRECTORY_SYNC_EVENT,
        enforceLockOnActiveSession
      );
    };
  }, [addToast]);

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
      // Backend có thể đang offline hoặc đang ở Dev Mode
    }
    try {
      await devLogoutAction();
    } catch {
      // ignore
    }
    setCurrentUser(null);
    safeRemoveStorage('animora_current_user');
    window.dispatchEvent(new Event('animora_user_sync'));
    addToast(translations[lang].loginModal.logoutToast);
    router.refresh();
  }, [addToast, lang, router]);

  const handleLoginSuccess = useCallback(
    (user: UserAccount, options?: { skipOwnerRedirect?: boolean }) => {
      // BR-USR-05 / EC-USR-07: Chặn đăng nhập thật khi tài khoản đã bị Admin khóa
      const lockCheck = checkAccountLockStatus({
        email: user.email,
        phone: user.phone,
      });
      if (lockCheck.locked) {
        setCurrentUser(null);
        safeRemoveStorage('animora_current_user');
        addToast(
          lockCheck.reason ||
            'Tài khoản của bạn đã bị Quản trị viên tạm khóa. Vui lòng liên hệ phòng khám.'
        );
        return;
      }

      setCurrentUser(user);
      addToast(
        lang === 'vi'
          ? `Chào mừng ${user.fullName} đã đăng nhập thành công!`
          : `Welcome back ${user.fullName}, logged in successfully!`
      );
      redirectAfterAuth(user, options?.skipOwnerRedirect);
    },
    [addToast, lang, redirectAfterAuth]
  );

  const handleRegisterSuccess = useCallback(
    (
      newUser: UserAccount,
      deduplicate = false,
      options?: { skipOwnerRedirect?: boolean }
    ) => {
      // Nghiệp vụ v1.5 Module 4.1 #5: Tự động gộp hồ sơ khách vãng lai theo SĐT khi đăng ký mới
      let mergedWalkIn = false;
      try {
        const normPhone = normalizeVietnamPhone(newUser.phone || '');
        if (normPhone) {
          const walkIns = loadWalkInCustomers();
          const existingWalkIn = findCustomerByPhone(normPhone, walkIns);
          if (existingWalkIn) {
            const updatedWalkIns = walkIns.map((c) =>
              c.id === existingWalkIn.id
                ? {
                    ...c,
                    email: newUser.email,
                    fullName: newUser.fullName || c.fullName,
                    hasWebAccount: true,
                    webAccountMethod: 'password' as const,
                    webAccountActivatedAt: new Date().toISOString(),
                  }
                : c
            );
            saveWalkInCustomers(updatedWalkIns);

            // Tự động sao chép thú cưng vãng lai tại quầy vào Hồ sơ thú cưng của User (đúng scope user mới, chống trùng theo id/tên)
            const walkInPets = loadWalkInPets().filter(
              (wp) => wp.customerId === existingWalkIn.id
            );
            if (walkInPets.length > 0) {
              const userProfilesKey = getScopedPetProfilesStorageKey(newUser);
              const userPetsKey = getScopedPetsStorageKey(newUser);
              const existingProfiles = safeGetStorage<PetProfileEntity[]>(
                userProfilesKey,
                []
              );
              const baseProfiles = Array.isArray(existingProfiles)
                ? existingProfiles
                : [];
              const toAdd: PetProfileEntity[] = walkInPets
                .filter(
                  (wp) =>
                    !baseProfiles.some(
                      (ep) =>
                        ep.id === wp.id ||
                        ep.name.trim().toLowerCase() === wp.name.trim().toLowerCase()
                    )
                )
                .map((wp) => {
                  const approxYears = Math.max(0, parseFloat(wp.age) || 1);
                  const birthYear = new Date().getFullYear() - Math.floor(approxYears);
                  return {
                    id: wp.id,
                    name: wp.name,
                    species: wp.species,
                    breed: wp.breed || 'Thú cưng tại quầy',
                    age: wp.age || '1 tuổi',
                    birthDate: `${birthYear}-01-01`,
                    weight: wp.weightKg > 0 ? `${wp.weightKg} kg` : '3 kg',
                    gender: wp.gender === 'Cái' ? 'Cái' : 'Đực',
                    coatColor: 'Tự nhiên',
                    coatColorEn: 'Natural',
                    photo:
                      wp.species === 'Mèo'
                        ? '/assets/images/about_fluffy_cat_1793177483392.jpg'
                        : '/assets/images/hero_golden_retriever_1793177482877.jpg',
                    allergies: wp.allergies || 'Không có',
                    allergiesEn: wp.allergies || 'None',
                    specialBehavior: wp.behaviorNote || undefined,
                    neutered: Boolean(wp.neutered),
                    medicalLocked: Boolean(wp.lockedByVet),
                    owner: wp.ownerName || newUser.fullName,
                    ownerPhone: wp.ownerPhone,
                    nextCheckupDate: '',
                    isHidden: Boolean(wp.isHidden),
                    note:
                      wp.behaviorNote ||
                      'Đồng bộ tự động từ hồ sơ khám tại quầy Animora',
                  };
                });
              if (toAdd.length > 0) {
                const mergedProfiles = [...toAdd, ...baseProfiles];
                safeSetStorage(userProfilesKey, mergedProfiles);
                safeSetStorage(userPetsKey, mergedProfiles);
                if (typeof window !== 'undefined') {
                  window.dispatchEvent(new Event(PET_SYNC_EVENT));
                }
              }
            }

            dispatchReceptionistSync();
            mergedWalkIn = true;
          }
        }
      } catch {
        // ignore walk-in merge storage error
      }

      setRegisteredUsers((prev) => {
        if (deduplicate && prev.some((u) => u.id === newUser.id)) return prev;
        return [...prev, newUser];
      });
      setCurrentUser(newUser);
      addToast(
        mergedWalkIn
          ? lang === 'vi'
            ? `Đăng ký thành công! Hồ sơ thú cưng & lịch sử khám trước đây của SĐT ${newUser.phone} đã được tự động đồng bộ.`
            : `Account created! Previous clinic records for ${newUser.phone} have been linked automatically.`
          : lang === 'vi'
          ? `Đăng ký thành công! Chào mừng ${newUser.fullName} đến với Animora.`
          : `Account created! Welcome ${newUser.fullName} to Animora.`
      );
      redirectAfterAuth(newUser, options?.skipOwnerRedirect);
    },
    [addToast, lang, redirectAfterAuth]
  );

  const handleUpdateUser = useCallback(
    (updatedUser: UserAccount, showToast = true) => {
      setCurrentUser(updatedUser);
      setRegisteredUsers((prev) =>
        prev.map((u) => (u.id === updatedUser.id ? updatedUser : u))
      );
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
    (identifier: string, newPassword: string, showToast = true) => {
      const cleanId = identifier.toLowerCase();
      setRegisteredUsers((prev) =>
        prev.map((u) =>
          u.email.toLowerCase() === cleanId || u.phone === cleanId
            ? { ...u, passwordHash: newPassword }
            : u
        )
      );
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

  return {
    registeredUsers,
    currentUser,
    isAuthResolved,
    hydrateAuthFromStorage,
    handleUniversalLogout,
    handleLoginSuccess,
    handleRegisterSuccess,
    handleUpdateUser,
    handleResetPasswordSuccess,
  };
}
