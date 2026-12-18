import React, { useState } from 'react';
import { AuthMode, Language, PageId, UserAccount } from '@/types';
import { translations } from '@/data/translations';
import { validateLoginInput, validateRegisterInput } from '@/policies/petLogic';
import {
  forgotPasswordUser,
  getAddressesUser,
  googleLoginUser,
  loginUser,
  registerUser,
  resetPasswordUser,
} from '@/services/animora/authApi';
import { mapBackendUserToAccount } from './authFlowHelpers';

export interface UseAuthFlowsParams {
  variant: 'page' | 'modal';
  lang: Language;
  mode: AuthMode;
  setMode: (mode: AuthMode) => void;
  registeredUsers?: UserAccount[];
  onLoginSuccess: (user: UserAccount) => void;
  onRegisterSuccess: (user: UserAccount) => void;
  onResetPasswordSuccess?: (identifier: string, newPassword: string) => void;
  onCloseModal?: () => void;
  onNavigate?: (page: PageId) => void;
  setErrorMsg: (msg: string) => void;
  setSuccessBanner: (msg: string) => void;
}

/**
 * Shared authentication flows for both AuthPage and LoginModal:
 * Real Backend Login, Register, Google OAuth 2.0, and Password Reset.
 */
export function useAuthFlows({
  variant,
  lang,
  mode,
  setMode,
  onLoginSuccess,
  onRegisterSuccess,
  onResetPasswordSuccess,
  onCloseModal,
  onNavigate,
  setErrorMsg,
  setSuccessBanner,
}: UseAuthFlowsParams) {
  const t = translations[lang].loginModal;

  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isSubmittingLogin, setIsSubmittingLogin] = useState(false);
  const [isSubmittingGoogle, setIsSubmittingGoogle] = useState(false);

  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPass, setShowRegPass] = useState(false);
  const [showRegConfirmPass, setShowRegConfirmPass] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [isSubmittingRegister, setIsSubmittingRegister] = useState(false);

  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotNewPass, setForgotNewPass] = useState('');
  const [forgotConfirmPass, setForgotConfirmPass] = useState('');
  const [forgotStep, setForgotStep] = useState<1 | 2>(1);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isResettingPassword, setIsResettingPassword] = useState(false);

  const resetGmailPicker = () => {
    // Kept as a no-op compatibility hook for modal/page mode switchers
  };

  const hydrateAddressesIfOwner = async (user: UserAccount): Promise<UserAccount> => {
    if (user.role !== 'owner') return user;
    try {
      const addresses = await getAddressesUser();
      return { ...user, addresses };
    } catch {
      return user;
    }
  };

  const handleGoogleCredentialLogin = async (credential: string) => {
    if (!credential) return;
    setErrorMsg('');
    setIsSubmittingGoogle(true);
    try {
      const beUser = await googleLoginUser(credential);
      const mappedUser = await hydrateAddressesIfOwner(
        mapBackendUserToAccount(beUser)
      );
      if (mode === 'register') {
        onRegisterSuccess(mappedUser);
      } else {
        onLoginSuccess(mappedUser);
      }
      onCloseModal?.();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'vi'
            ? 'Xác thực Google OAuth 2.0 thất bại. Vui lòng thử lại.'
            : 'Google OAuth 2.0 authentication failed. Please try again.'
      );
    } finally {
      setIsSubmittingGoogle(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const cleanId = loginIdentifier.trim();

    if (variant === 'modal') {
      const validation = validateLoginInput(cleanId, loginPassword);
      if (!validation.isValid) {
        setErrorMsg(lang === 'vi' ? validation.errorVi || '' : validation.errorEn || '');
        return;
      }
    } else if (!cleanId || !loginPassword.trim()) {
      setErrorMsg(
        lang === 'vi'
          ? 'Vui lòng nhập đầy đủ Email/Số điện thoại và mật khẩu.'
          : 'Please enter both Email/Phone and password.'
      );
      return;
    }

    setIsSubmittingLogin(true);
    try {
      const beUser = await loginUser(cleanId, loginPassword);
      const mappedUser = await hydrateAddressesIfOwner(
        mapBackendUserToAccount(beUser)
      );
      onLoginSuccess(mappedUser);
      onCloseModal?.();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'vi'
            ? 'Thông tin đăng nhập hoặc mật khẩu không chính xác.'
            : 'Invalid email/phone or password.'
      );
    } finally {
      setIsSubmittingLogin(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const cleanName = regName.trim();
    const cleanEmail = regEmail.trim().toLowerCase();
    const cleanPhone = regPhone.trim().replace(/\s+/g, '');

    const validation = validateRegisterInput({
      fullName: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      password: regPassword,
      confirmPassword: regConfirmPassword,
      agreedTerms: agreeTerms,
    });
    if (!validation.isValid) {
      setErrorMsg(lang === 'vi' ? validation.errorVi || '' : validation.errorEn || '');
      return;
    }

    setIsSubmittingRegister(true);
    try {
      const beUser = await registerUser({
        fullName: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        password: regPassword,
        confirmPassword: regConfirmPassword,
      });
      const mappedUser = await hydrateAddressesIfOwner(
        mapBackendUserToAccount(beUser)
      );
      onRegisterSuccess(mappedUser);
      onCloseModal?.();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'vi'
            ? 'Đăng ký thất bại. Vui lòng kiểm tra lại thông tin.'
            : 'Registration failed. Please check your details.'
      );
    } finally {
      setIsSubmittingRegister(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const cleanId = forgotIdentifier.trim().toLowerCase();
    if (!cleanId || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanId)) {
      setErrorMsg(
        lang === 'vi'
          ? 'Vui lòng nhập địa chỉ Email hợp lệ đã đăng ký.'
          : 'Please enter a valid registered Email address.'
      );
      return;
    }

    setIsSendingOtp(true);
    try {
      await forgotPasswordUser(cleanId);
      setForgotOtp('');
      setForgotStep(2);
      setSuccessBanner(
        lang === 'vi'
          ? 'Yêu cầu đặt lại mật khẩu đã được gửi! Vui lòng kiểm tra Email để lấy mã/liên kết đặt lại mật khẩu.'
          : 'Password reset request sent! Check your email for the reset code or link.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'vi'
            ? 'Không thể gửi yêu cầu đặt lại mật khẩu.'
            : 'Failed to send password reset request.'
      );
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!forgotOtp.trim() || !forgotNewPass.trim()) {
      setErrorMsg(
        lang === 'vi'
          ? 'Vui lòng nhập mã xác thực và mật khẩu mới.'
          : 'Please enter the reset token and new password.'
      );
      return;
    }
    if (forgotNewPass.length < 6) {
      setErrorMsg(
        lang === 'vi'
          ? 'Mật khẩu mới phải có ít nhất 6 ký tự.'
          : 'New password must be at least 6 characters.'
      );
      return;
    }
    if (forgotNewPass !== forgotConfirmPass) {
      setErrorMsg(
        lang === 'vi'
          ? 'Mật khẩu xác nhận không khớp.'
          : 'Confirmation password does not match.'
      );
      return;
    }

    setIsResettingPassword(true);
    try {
      await resetPasswordUser(forgotOtp.trim(), forgotNewPass, forgotConfirmPass);
      onResetPasswordSuccess?.(forgotIdentifier.trim(), forgotNewPass);
      setSuccessBanner(t.resetSuccessToast);
      setLoginIdentifier(forgotIdentifier.trim());
      setLoginPassword('');
      setForgotConfirmPass('');
      setForgotNewPass('');
      setForgotOtp('');
      setMode('login');
      onNavigate?.('login');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'vi'
            ? 'Đặt lại mật khẩu thất bại. Vui lòng kiểm tra lại mã xác thực.'
            : 'Password reset failed. Please verify your token.'
      );
    } finally {
      setIsResettingPassword(false);
    }
  };

  return {
    resetGmailPicker,
    loginIdentifier,
    setLoginIdentifier,
    loginPassword,
    setLoginPassword,
    showLoginPass,
    setShowLoginPass,
    rememberMe,
    setRememberMe,
    isSubmittingLogin,
    isSubmittingGoogle,
    regName,
    setRegName,
    regEmail,
    setRegEmail,
    regPhone,
    setRegPhone,
    regPassword,
    setRegPassword,
    regConfirmPassword,
    setRegConfirmPassword,
    showRegPass,
    setShowRegPass,
    showRegConfirmPass,
    setShowRegConfirmPass,
    agreeTerms,
    setAgreeTerms,
    isSubmittingRegister,
    forgotIdentifier,
    setForgotIdentifier,
    forgotOtp,
    setForgotOtp,
    forgotNewPass,
    setForgotNewPass,
    forgotConfirmPass,
    setForgotConfirmPass,
    forgotStep,
    setForgotStep,
    isSendingOtp,
    isResettingPassword,
    handleGoogleCredentialLogin,
    handleLoginSubmit,
    handleRegisterSubmit,
    handleSendOtp,
    handleResetPassword,
  };
}

export type UseAuthFlowsReturn = ReturnType<typeof useAuthFlows>;
