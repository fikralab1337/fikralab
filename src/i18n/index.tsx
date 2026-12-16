import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { LanguageCode } from '../core/types';
import type { TranslationDictionary } from './types';
import { SUPPORTED_LANGUAGES } from './types';
export { SUPPORTED_LANGUAGES };
import { en } from './locales/en';
import { fr } from './locales/fr';
import { es } from './locales/es';
import { ar } from './locales/ar';

const DICTIONARIES: Record<LanguageCode, TranslationDictionary> = {
  en,
  fr,
  es,
  ar,
};

const STORAGE_KEY = 'fikralab.language';

interface I18nContextValue {
  language: LanguageCode;
  dir: 'ltr' | 'rtl';
  t: TranslationDictionary;
  setLanguage: (lang: LanguageCode) => void;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function getInitialLanguage(): LanguageCode {
  try {
    const saved = localStorage.getItem(STORAGE_KEY) as LanguageCode | null;
    if (saved && saved in DICTIONARIES) return saved;
  } catch {
    // ignore storage errors
  }
  return 'en';
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<LanguageCode>(getInitialLanguage);

  const dir = useMemo<'ltr' | 'rtl'>(() => {
    return SUPPORTED_LANGUAGES.find((l) => l.code === language)?.dir ?? 'ltr';
  }, [language]);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = dir;
    try {
      localStorage.setItem(STORAGE_KEY, language);
    } catch {
      // ignore
    }
  }, [language, dir]);

  const setLanguage = (lang: LanguageCode) => {
    if (lang in DICTIONARIES) {
      setLanguageState(lang);
    }
  };

  const value = useMemo<I18nContextValue>(
    () => ({
      language,
      dir,
      t: DICTIONARIES[language],
      setLanguage,
    }),
    [language, dir]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within I18nProvider');
  }
  return ctx;
}
