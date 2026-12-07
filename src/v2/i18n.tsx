import React, { createContext, useContext, useEffect, useState } from 'react';

export type Locale = 'zh' | 'en';

const STORAGE_KEY = 'tuiyan_locale';

let activeLocale: Locale = 'zh';

export function detectInitialLocale(): Locale {
  if (typeof window === 'undefined') return 'zh';
  try {
    const params = new URLSearchParams(window.location.search);
    const qp = params.get('lang')?.toLowerCase();
    if (qp === 'en' || qp === 'en-us' || qp === 'english') return 'en';
    if (qp === 'zh' || qp === 'zh-cn' || qp === 'cn') return 'zh';

    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'zh') return saved;

    const navLang = (window.navigator.language || '').toLowerCase();
    return navLang.startsWith('zh') ? 'zh' : 'en';
  } catch {
    return 'zh';
  }
}

export function getCurrentLocale(): Locale {
  return activeLocale;
}

export function isEnglishPrompt(text: string): boolean {
  const cjk = (text.match(/[\u4e00-\u9fff]/g) ?? []).length;
  const latin = (text.match(/[a-zA-Z]/g) ?? []).length;
  return latin >= 6 && cjk === 0;
}

export interface I18nContextValue {
  locale: Locale;
  isEn: boolean;
  setLocale: (next: Locale) => void;
  L: (zh: string, en: string) => string;
}

const I18nContext = createContext<I18nContextValue>({
  locale: 'zh',
  isEn: false,
  setLocale: () => {},
  L: (zh) => zh,
});

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [locale, setLocaleState] = useState<Locale>(() => {
    const initial = detectInitialLocale();
    activeLocale = initial;
    return initial;
  });

  const setLocale = (next: Locale) => {
    activeLocale = next;
    setLocaleState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage quota errors
    }
  };

  useEffect(() => {
    activeLocale = locale;
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale === 'en' ? 'en' : 'zh-CN';
      document.title = locale === 'en' ? 'Tuiyan' : '推衍';
    }
  }, [locale]);

  const value: I18nContextValue = {
    locale,
    isEn: locale === 'en',
    setLocale,
    L: (zh, en) => (locale === 'en' ? en : zh),
  };

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
