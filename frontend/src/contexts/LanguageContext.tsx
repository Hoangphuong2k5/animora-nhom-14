import React, { createContext, useContext, useEffect, useSyncExternalStore } from 'react';
import i18n from '@/locales/i18n';
import { Language } from '@/types';

interface LanguageContextType {
  lang: Language;
  toggleLanguage: () => void;
  setLanguage: (lang: Language) => void;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

const languageListeners = new Set<() => void>();
let inMemoryLang: Language | null = null;

function subscribeLanguage(listener: () => void) {
  languageListeners.add(listener);
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', listener);
  }
  return () => {
    languageListeners.delete(listener);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', listener);
    }
  };
}

function getClientLanguage(): Language {
  if (inMemoryLang) return inMemoryLang;
  try {
    const saved = localStorage.getItem('animora_lang');
    if (saved === 'en' || saved === 'vi') {
      return saved;
    }
  } catch {
    // ignore
  }
  return 'vi';
}

function getServerLanguage(): Language {
  return 'vi';
}

export const LanguageProvider = ({ children }: { children: React.ReactNode }) => {
  const lang = useSyncExternalStore(subscribeLanguage, getClientLanguage, getServerLanguage);

  useEffect(() => {
    i18n.changeLanguage(lang);
  }, [lang]);

  const setLanguage = (newLang: Language) => {
    inMemoryLang = newLang;
    try {
      localStorage.setItem('animora_lang', newLang);
    } catch {
      // ignore
    }
    languageListeners.forEach((listener) => listener());
  };

  const toggleLanguage = () => setLanguage(lang === 'vi' ? 'en' : 'vi');

  return (
    <LanguageContext.Provider value={{ lang, toggleLanguage, setLanguage }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = (): LanguageContextType => {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
};
