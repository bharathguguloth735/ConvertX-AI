/// <reference types="vite/client" />
/**
 * @fileoverview Internationalization (i18n) Configuration Module for ConvertXAI.
 * Configures i18next with multi-language resources, automatic browser language detection,
 * persistent storage synchronization, and dynamic RTL text direction switching.
 */
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './locales/en.json';
import hi from './locales/hi.json';
import te from './locales/te.json';

const localeModules = import.meta.glob<Record<string, unknown>>('./locales/*.json', { eager: true });
const resolveLocale = (code: string, fallback: Record<string, unknown> = en) => {
  const mod = localeModules[`./locales/${code}.json`];
  if (!mod) return fallback;
  return ((mod as { default?: Record<string, unknown> }).default ?? mod) || fallback;
};

/** LocalStorage key for persisting user language preference. */
export const STORAGE_LANG_KEY = 'convertx_language';

/** Metadata descriptor for supported platform languages. */
export interface LanguageMeta {
  code: string;
  label: string;
  native: string;
  dir: 'ltr' | 'rtl';
}

/** Array of all 8 officially supported global languages with metadata. */
export const SUPPORTED_LANGUAGES: LanguageMeta[] = [
  { code: 'en', label: 'English', native: 'English', dir: 'ltr' },
  { code: 'es', label: 'Spanish', native: 'Español', dir: 'ltr' },
  { code: 'fr', label: 'French', native: 'Français', dir: 'ltr' },
  { code: 'de', label: 'German', native: 'Deutsch', dir: 'ltr' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी', dir: 'ltr' },
  { code: 'te', label: 'Telugu', native: 'తెలుగు', dir: 'ltr' },
  { code: 'ja', label: 'Japanese', native: '日本語', dir: 'ltr' },
  { code: 'ar', label: 'Arabic', native: 'العربية', dir: 'rtl' },
];

export const VALID_LANGUAGE_CODES = SUPPORTED_LANGUAGES.map((l) => l.code);

/**
 * Automatically detects user preferred language from storage, browser, or falls back to 'en'.
 *
 * @returns {string} Two-letter ISO language code.
 */
export const detectUserLanguage = (): string => {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = localStorage.getItem(STORAGE_LANG_KEY);
    if (saved && VALID_LANGUAGE_CODES.includes(saved)) {
      return saved;
    }
    const navLangs = navigator.languages || [navigator.language || 'en'];
    for (const raw of navLangs) {
      const code = (raw || '').toLowerCase().trim().split('-')[0];
      if (VALID_LANGUAGE_CODES.includes(code)) {
        return code;
      }
    }
  } catch {
    // ignore storage or browser access errors
  }
  return 'en';
};

const initialLanguage = detectUserLanguage();

i18n
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: en },
      hi: { translation: hi },
      te: { translation: te },
      es: { translation: resolveLocale('es') },
      fr: { translation: resolveLocale('fr') },
      de: { translation: resolveLocale('de') },
      ja: { translation: resolveLocale('ja') },
      ar: { translation: resolveLocale('ar') },
    },
    lng: initialLanguage,
    fallbackLng: 'en',
    react: {
      useSuspense: false,
      bindI18n: 'languageChanged loaded',
      bindI18nStore: 'added removed',
    },
    interpolation: {
      escapeValue: false,
    },
  });

if (typeof document !== 'undefined') {
  document.documentElement.lang = initialLanguage;
  document.documentElement.dir = initialLanguage === 'ar' ? 'rtl' : 'ltr';
}

/**
 * Changes active application language, updates HTML attributes, and persists preference.
 *
 * @param {string} lng - Target ISO language code.
 * @returns {Promise<void>}
 */
export const changeLanguage = async (lng: string): Promise<void> => {
  try {
    localStorage.setItem(STORAGE_LANG_KEY, lng);
    await i18n.changeLanguage(lng);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lng;
      document.documentElement.dir = lng === 'ar' ? 'rtl' : 'ltr';
    }
  } catch (err) {
    console.warn('Failed to switch language:', err);
  }
};

export default i18n;
