'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AuthMode, Language } from '@/types';
import { GoogleLogoIcon } from './authConstants';

interface GoogleCredentialResponse {
  credential?: string;
  select_by?: string;
}

interface GoogleRenderButtonOptions {
  type?: 'standard' | 'icon';
  theme?: 'outline' | 'filled_blue' | 'filled_black';
  size?: 'large' | 'medium' | 'small';
  text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
  shape?: 'rectangular' | 'pill' | 'circle' | 'square';
  logo_alignment?: 'left' | 'center';
  width?: number;
  locale?: string;
}

interface GoogleIdentityAccountsId {
  initialize: (config: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
  }) => void;
  renderButton: (parent: HTMLElement, options: GoogleRenderButtonOptions) => void;
}

interface WindowWithGoogle extends Window {
  google?: {
    accounts?: {
      id?: GoogleIdentityAccountsId;
    };
  };
}

const GOOGLE_GSI_SCRIPT_ID = 'animora-google-gsi-client';
const GOOGLE_GSI_SRC = 'https://accounts.google.com/gsi/client';
const PUBLIC_GOOGLE_CLIENT_ID = (
  process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || ''
).trim();

interface GoogleQuickLoginSectionProps {
  lang: Language;
  mode: AuthMode;
  isSubmittingGoogle?: boolean;
  onGoogleCredential?: (credential: string) => void;
}

/**
 * Google OAuth 2.0 (Google Identity Services) Sign-In section calling real `POST /api/v1/auth/google`.
 */
export const GoogleQuickLoginSection = ({
  lang,
  mode,
  isSubmittingGoogle = false,
  onGoogleCredential,
}: GoogleQuickLoginSectionProps) => {
  const gsiContainerRef = useRef<HTMLDivElement | null>(null);
  const onCredentialRef = useRef(onGoogleCredential);
  const [gsiLoadFailed, setGsiLoadFailed] = useState(false);

  const hasLiveGoogleOAuth = Boolean(PUBLIC_GOOGLE_CLIENT_ID && onGoogleCredential);

  useEffect(() => {
    onCredentialRef.current = onGoogleCredential;
  }, [onGoogleCredential]);

  useEffect(() => {
    if (!hasLiveGoogleOAuth || typeof window === 'undefined') {
      return;
    }

    let cancelled = false;
    const win = window as WindowWithGoogle;

    const renderGsiButton = () => {
      if (cancelled) return;
      const accountsId = win.google?.accounts?.id;
      const container = gsiContainerRef.current;
      if (!accountsId || !container) return;

      accountsId.initialize({
        client_id: PUBLIC_GOOGLE_CLIENT_ID,
        callback: (response) => {
          if (response?.credential && onCredentialRef.current) {
            onCredentialRef.current(response.credential);
          }
        },
        auto_select: false,
        cancel_on_tap_outside: true,
      });

      while (container.firstChild) {
        container.removeChild(container.firstChild);
      }
      const measuredWidth = Math.min(
        Math.max(Math.floor(container.clientWidth || 320), 240),
        400
      );
      accountsId.renderButton(container, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        shape: 'pill',
        width: measuredWidth,
        text: mode === 'register' ? 'signup_with' : 'signin_with',
        locale: lang === 'vi' ? 'vi' : 'en',
      });

      setGsiLoadFailed(false);
    };

    if (win.google?.accounts?.id) {
      queueMicrotask(renderGsiButton);
      return () => {
        cancelled = true;
      };
    }

    let script = document.getElementById(
      GOOGLE_GSI_SCRIPT_ID
    ) as HTMLScriptElement | null;

    const handleLoad = () => renderGsiButton();
    const handleError = () => {
      if (!cancelled) {
        setGsiLoadFailed(true);
      }
    };

    if (!script) {
      script = document.createElement('script');
      script.id = GOOGLE_GSI_SCRIPT_ID;
      script.src = GOOGLE_GSI_SRC;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }

    script.addEventListener('load', handleLoad);
    script.addEventListener('error', handleError);

    return () => {
      cancelled = true;
      script?.removeEventListener('load', handleLoad);
      script?.removeEventListener('error', handleError);
    };
  }, [hasLiveGoogleOAuth, lang, mode]);

  if (!hasLiveGoogleOAuth) {
    return null;
  }

  const showLiveGoogleButton = !gsiLoadFailed;

  return (
    <div className="space-y-2 pt-0.5">
      <div className="flex items-center gap-2.5 my-1.5">
        <div className="flex-1 border-t border-[var(--border)]" />
        <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          {lang === 'vi' ? 'hoặc tiếp tục với' : 'or continue with'}
        </span>
        <div className="flex-1 border-t border-[var(--border)]" />
      </div>

      {showLiveGoogleButton ? (
        <div className="space-y-1.5">
          {isSubmittingGoogle && (
            <div className="w-full h-[40px] px-4 rounded-xl border border-[var(--border)] bg-[var(--bg)] flex items-center justify-center gap-2 text-[13px] font-bold text-[var(--text)]">
              <Loader2 className="w-4 h-4 animate-spin text-[var(--primary)]" />
              <span>
                {lang === 'vi'
                  ? 'Đang xác thực với Google...'
                  : 'Verifying with Google...'}
              </span>
            </div>
          )}
          <div
            ref={gsiContainerRef}
            data-testid="google-gsi-button-container"
            className={
              isSubmittingGoogle
                ? 'hidden'
                : 'w-full flex items-center justify-center min-h-[40px]'
            }
          />
        </div>
      ) : (
        <div
          data-testid="google-oauth-unavailable"
          className="w-full px-3.5 py-2.5 rounded-xl border border-dashed border-[var(--border)] bg-[var(--bg)] flex items-center justify-center gap-2 text-[11.5px] font-semibold text-[var(--text-muted)] text-center"
        >
          <GoogleLogoIcon className="w-4 h-4 shrink-0 opacity-70" />
          <span>
            {lang === 'vi'
              ? 'Tạm thời không thể tải đăng nhập Google. Vui lòng đăng nhập bằng Email hoặc Số điện thoại.'
              : 'Unable to load Google Sign-In right now. Please sign in with Email or Phone.'}
          </span>
        </div>
      )}
    </div>
  );
};
