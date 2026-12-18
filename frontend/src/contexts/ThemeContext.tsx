'use client';

import React, { createContext, useContext, useEffect, useCallback, useSyncExternalStore } from 'react';

interface ThemeContextType {
  darkMode: boolean;
  toggleDarkMode: () => void;
  setDarkMode: (val: boolean) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const themeListeners = new Set<() => void>();
let inMemoryDark: boolean | null = null;

function subscribeTheme(listener: () => void) {
  themeListeners.add(listener);
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', listener);
  }
  return () => {
    themeListeners.delete(listener);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', listener);
    }
  };
}

function getClientDarkMode(): boolean {
  if (inMemoryDark !== null) return inMemoryDark;
  try {
    const saved = localStorage.getItem('animora_theme');
    if (saved !== null) {
      return saved === 'dark';
    }
    if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}

function getServerDarkMode(): boolean {
  return false;
}

export const ThemeProvider = ({ children }: { children: React.ReactNode }) => {
  const darkMode = useSyncExternalStore(subscribeTheme, getClientDarkMode, getServerDarkMode);

  // Sync DOM with dark mode state
  const applyThemeDom = useCallback((isDark: boolean) => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const theme = isDark ? 'dark' : 'light';
    root.setAttribute('data-theme', theme);
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, []);

  useEffect(() => {
    applyThemeDom(darkMode);
  }, [darkMode, applyThemeDom]);

  const setDarkMode = useCallback((val: boolean) => {
    inMemoryDark = val;
    applyThemeDom(val);
    try {
      localStorage.setItem('animora_theme', val ? 'dark' : 'light');
    } catch {
      // ignore
    }
    themeListeners.forEach((listener) => listener());
  }, [applyThemeDom]);

  const toggleDarkMode = useCallback(() => {
    setDarkMode(!getClientDarkMode());
  }, [setDarkMode]);

  return (
    <ThemeContext.Provider value={{ darkMode, toggleDarkMode, setDarkMode }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = (): ThemeContextType => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};
