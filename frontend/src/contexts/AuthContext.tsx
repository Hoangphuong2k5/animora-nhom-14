import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { UserAccount } from '@/types';
import { getMeUser, logoutUser } from '@/services/animora/authApi';
import { mapBackendUserToAccount } from '@/components/auth/shared/authFlowHelpers';

interface AuthContextType {
  currentUser: UserAccount | null;
  setCurrentUser: (user: UserAccount | null) => void;
  isLoggedIn: boolean;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);

  const syncFromApi = useCallback(async () => {
    try {
      const me = await getMeUser();
      setCurrentUser(mapBackendUserToAccount(me));
    } catch {
      setCurrentUser(null);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const handleSync = (event?: Event) => {
      if (!active) return;
      if (
        event instanceof CustomEvent &&
        event.detail &&
        typeof event.detail === 'object' &&
        'user' in event.detail
      ) {
        setCurrentUser((event.detail as { user?: UserAccount | null }).user ?? null);
        return;
      }
      void syncFromApi();
    };

    handleSync();
    window.addEventListener('animora_user_sync', handleSync);
    return () => {
      active = false;
      window.removeEventListener('animora_user_sync', handleSync);
    };
  }, [syncFromApi]);

  const logout = useCallback(async () => {
    try {
      await logoutUser();
    } catch {
      // Ignore network error on logout
    }
    setCurrentUser(null);
    window.dispatchEvent(new Event('animora_user_sync'));
  }, []);

  return (
    <AuthContext.Provider value={{ currentUser, setCurrentUser, isLoggedIn: Boolean(currentUser), logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
