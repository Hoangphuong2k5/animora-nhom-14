import React, { useCallback, useEffect, useState } from 'react';
import { Language, UserAccount } from '@/types';
import {
  changePasswordUser,
  createAddressUser,
  deleteAddressUser,
  getAddressesUser,
  getProfileUser,
  updateAddressUser,
  updateProfileUser,
} from '@/services/animora/authApi';
import { mapBackendUserToAccount } from './authFlowHelpers';

interface UseAccountManagementParams {
  lang: Language;
  currentUser: UserAccount | null;
  onUpdateUser: (updatedUser: UserAccount) => void;
  onRequireRelogin?: () => void;
  setErrorMsg: (msg: string) => void;
  setSuccessBanner: (msg: string) => void;
}

/**
 * Shared account management hook backed by real `/users/profile`,
 * `/users/addresses`, and `/auth/change-password` endpoints with immediate refetch on C/U/D.
 */
export function useAccountManagement({
  lang,
  currentUser,
  onUpdateUser,
  onRequireRelogin,
  setErrorMsg,
  setSuccessBanner,
}: UseAccountManagementParams) {
  const [accountTab, setAccountTab] = useState<'profile' | 'addresses' | 'security'>(
    'profile'
  );
  const [editName, setEditName] = useState(currentUser?.fullName ?? '');
  const [editEmail, setEditEmail] = useState(currentUser?.email ?? '');
  const [editPhone, setEditPhone] = useState(currentUser?.phone ?? '');

  // Address Form State
  const [showAddAddress, setShowAddAddress] = useState(false);
  const [addrLabel, setAddrLabel] = useState('');
  const [addrRecipient, setAddrRecipient] = useState(currentUser?.fullName ?? '');
  const [addrPhone, setAddrPhone] = useState(currentUser?.phone ?? '');
  const [addrLine, setAddrLine] = useState('');
  const [addrWard, setAddrWard] = useState('');
  const [addrDistrict, setAddrDistrict] = useState('');
  const [addrCity, setAddrCity] = useState('');

  // Password Change State
  const [currentPassInput, setCurrentPassInput] = useState('');
  const [newPassInput, setNewPassInput] = useState('');
  const [confirmNewPassInput, setConfirmNewPassInput] = useState('');

  // Async loading & error states
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isLoadingAddresses, setIsLoadingAddresses] = useState(false);
  const [isMutatingAddress, setIsMutatingAddress] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [addressesError, setAddressesError] = useState<string | null>(null);

  const userSyncKey = currentUser
    ? `${currentUser.id}|${currentUser.fullName}|${currentUser.email}|${currentUser.phone}`
    : '';
  const [syncedUserKey, setSyncedUserKey] = useState(userSyncKey);

  if (syncedUserKey !== userSyncKey) {
    setSyncedUserKey(userSyncKey);
    if (currentUser) {
      setEditName(currentUser.fullName);
      setEditEmail(currentUser.email);
      setEditPhone(currentUser.phone);
      setAddrRecipient(currentUser.fullName);
      setAddrPhone(currentUser.phone);
    }
  }

  const refetchAddresses = useCallback(
    async (baseUser: UserAccount) => {
      if (baseUser.role !== 'owner') return baseUser.addresses;
      setIsLoadingAddresses(true);
      setAddressesError(null);
      try {
        const freshAddresses = await getAddressesUser();
        onUpdateUser({
          ...baseUser,
          addresses: freshAddresses,
        });
        return freshAddresses;
      } catch (err) {
        setAddressesError(
          err instanceof Error
            ? err.message
            : lang === 'vi'
              ? 'Không thể tải danh sách địa chỉ từ máy chủ.'
              : 'Unable to load addresses from server.'
        );
        return baseUser.addresses;
      } finally {
        setIsLoadingAddresses(false);
      }
    },
    [lang, onUpdateUser]
  );

  // Hydrate addresses from BE when entering account screen for owner role
  const currentUserId = currentUser?.id;
  const currentUserRole = currentUser?.role;
  useEffect(() => {
    if (!currentUserId || currentUserRole !== 'owner') return;
    let cancelled = false;
    const load = async () => {
      setIsLoadingAddresses(true);
      setAddressesError(null);
      try {
        const fresh = await getAddressesUser();
        if (!cancelled && currentUser) {
          onUpdateUser({
            ...currentUser,
            addresses: fresh,
          });
        }
      } catch (err) {
        if (!cancelled) {
          setAddressesError(
            err instanceof Error
              ? err.message
              : lang === 'vi'
                ? 'Không thể tải danh sách địa chỉ.'
                : 'Unable to load addresses.'
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoadingAddresses(false);
        }
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
    // Only re-fetch when user ID or role changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUserId, currentUserRole]);

  const handleRetryAddresses = useCallback(() => {
    if (!currentUser) return;
    void refetchAddresses(currentUser);
  }, [currentUser, refetchAddresses]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    setErrorMsg('');
    setSuccessBanner('');

    if (editName.trim().length < 2) {
      setErrorMsg(
        lang === 'vi'
          ? 'Họ và tên phải có ít nhất 2 ký tự.'
          : 'Name must be at least 2 characters.'
      );
      return;
    }

    const cleanPhone = editPhone.trim().replace(/\s+/g, '');
    if (cleanPhone && !/^(0|\+84)[3|5|7|8|9][0-9]{8}$/.test(cleanPhone)) {
      setErrorMsg(
        lang === 'vi'
          ? 'Số điện thoại không đúng định dạng Việt Nam (10 số).'
          : 'Invalid 10-digit Vietnamese phone number.'
      );
      return;
    }

    setIsSavingProfile(true);
    try {
      await updateProfileUser({
        fullName: editName.trim(),
        ...(cleanPhone ? { phone: cleanPhone } : {}),
      });
      const freshProfile = await getProfileUser();
      const mapped = mapBackendUserToAccount(freshProfile);
      mapped.addresses = currentUser.addresses;
      onUpdateUser(mapped);
      setSuccessBanner(
        lang === 'vi'
          ? 'Đã cập nhật thông tin cá nhân thành công!'
          : 'Personal profile updated successfully!'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'vi'
            ? 'Không thể lưu thông tin hồ sơ. Vui lòng thử lại.'
            : 'Failed to save profile. Please try again.'
      );
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    setErrorMsg('');
    setSuccessBanner('');

    if (
      !addrRecipient.trim() ||
      !addrPhone.trim() ||
      !addrLine.trim() ||
      !addrCity.trim()
    ) {
      setErrorMsg(
        lang === 'vi'
          ? 'Vui lòng điền đầy đủ người nhận, số điện thoại, địa chỉ đường/phố và Tỉnh/Thành phố.'
          : 'Please complete recipient name, phone, street address, and city.'
      );
      return;
    }

    setIsMutatingAddress(true);
    try {
      await createAddressUser({
        addressLabel: addrLabel.trim() || (lang === 'vi' ? 'Nhà riêng' : 'Home'),
        receiverName: addrRecipient.trim(),
        phone: addrPhone.trim().replace(/\s+/g, ''),
        streetAddress: addrLine.trim(),
        ...(addrWard.trim() ? { ward: addrWard.trim() } : {}),
        ...(addrDistrict.trim() ? { district: addrDistrict.trim() } : {}),
        city: addrCity.trim(),
        isDefault: currentUser.addresses.length === 0,
      });

      const freshAddresses = await getAddressesUser();
      onUpdateUser({
        ...currentUser,
        addresses: freshAddresses,
      });
      setAddrLabel('');
      setAddrLine('');
      setAddrWard('');
      setAddrDistrict('');
      setAddrCity('');
      setShowAddAddress(false);
      setSuccessBanner(
        lang === 'vi' ? 'Đã thêm địa chỉ giao hàng mới!' : 'New delivery address added!'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'vi'
            ? 'Không thể thêm địa chỉ mới. Vui lòng thử lại.'
            : 'Failed to add address. Please try again.'
      );
    } finally {
      setIsMutatingAddress(false);
    }
  };

  const handleSetDefaultAddress = async (addrId: string) => {
    if (!currentUser) return;
    setErrorMsg('');
    setSuccessBanner('');
    setIsMutatingAddress(true);
    try {
      await updateAddressUser(addrId, { isDefault: true });
      const freshAddresses = await getAddressesUser();
      onUpdateUser({
        ...currentUser,
        addresses: freshAddresses,
      });
      setSuccessBanner(
        lang === 'vi'
          ? 'Đã cập nhật địa chỉ mặc định!'
          : 'Default address updated!'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'vi'
            ? 'Không thể đặt địa chỉ mặc định.'
            : 'Failed to update default address.'
      );
    } finally {
      setIsMutatingAddress(false);
    }
  };

  const handleDeleteAddress = async (addrId: string) => {
    if (!currentUser) return;
    setErrorMsg('');
    setSuccessBanner('');
    setIsMutatingAddress(true);
    try {
      await deleteAddressUser(addrId);
      const freshAddresses = await getAddressesUser();
      onUpdateUser({
        ...currentUser,
        addresses: freshAddresses,
      });
      setSuccessBanner(
        lang === 'vi' ? 'Đã xóa địa chỉ giao hàng!' : 'Delivery address deleted!'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'vi'
            ? 'Không thể xóa địa chỉ.'
            : 'Failed to delete address.'
      );
    } finally {
      setIsMutatingAddress(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    setErrorMsg('');
    setSuccessBanner('');

    const isOAuthOnly = Boolean(
      currentUser.isOAuth && currentUser.hasPassword === false
    );

    if (!isOAuthOnly && !currentPassInput.trim()) {
      setErrorMsg(
        lang === 'vi'
          ? 'Vui lòng nhập mật khẩu hiện tại.'
          : 'Please enter your current password.'
      );
      return;
    }

    if (newPassInput.length < 6) {
      setErrorMsg(
        lang === 'vi'
          ? 'Mật khẩu mới phải có ít nhất 6 ký tự.'
          : 'New password must be at least 6 characters.'
      );
      return;
    }

    if (newPassInput !== confirmNewPassInput) {
      setErrorMsg(
        lang === 'vi'
          ? 'Xác nhận mật khẩu mới không khớp.'
          : 'New password confirmation does not match.'
      );
      return;
    }

    setIsChangingPassword(true);
    try {
      await changePasswordUser(
        currentPassInput,
        newPassInput,
        confirmNewPassInput
      );
      setCurrentPassInput('');
      setNewPassInput('');
      setConfirmNewPassInput('');
      setSuccessBanner(
        lang === 'vi'
          ? 'Đổi mật khẩu thành công! Vui lòng đăng nhập lại với mật khẩu mới.'
          : 'Password changed successfully! Please sign in again with your new password.'
      );
      onRequireRelogin?.();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'vi'
            ? 'Đổi mật khẩu thất bại. Vui lòng kiểm tra lại mật khẩu hiện tại.'
            : 'Failed to change password. Please verify your current password.'
      );
    } finally {
      setIsChangingPassword(false);
    }
  };

  return {
    accountTab,
    setAccountTab,
    editName,
    setEditName,
    editEmail,
    setEditEmail,
    editPhone,
    setEditPhone,
    showAddAddress,
    setShowAddAddress,
    addrLabel,
    setAddrLabel,
    addrRecipient,
    setAddrRecipient,
    addrPhone,
    setAddrPhone,
    addrLine,
    setAddrLine,
    addrWard,
    setAddrWard,
    addrDistrict,
    setAddrDistrict,
    addrCity,
    setAddrCity,
    currentPassInput,
    setCurrentPassInput,
    newPassInput,
    setNewPassInput,
    confirmNewPassInput,
    setConfirmNewPassInput,
    isSavingProfile,
    isLoadingAddresses,
    isMutatingAddress,
    isChangingPassword,
    addressesError,
    handleRetryAddresses,
    handleSaveProfile,
    handleAddAddress,
    handleSetDefaultAddress,
    handleDeleteAddress,
    handleChangePassword,
  };
}

export type UseAccountManagementReturn = ReturnType<typeof useAccountManagement>;
