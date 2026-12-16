/// <reference types="vite/client" />
/**
 * @fileoverview Internationalization (i18n) Configuration Module for ConvertXAI.
 * Configures i18next with multi-language resources, automatic browser language detection,
 * persistent storage synchronization, and dynamic RTL text direction switching.
 */
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './locales/en.json';

const localeLoaders = import.meta.glob<{ default?: Record<string, unknown> } | Record<string, unknown>>('./locales/*.json');

const loadLocale = async (code: string): Promise<void> => {
  if (!code || code === 'en' || i18n.hasResourceBundle(code, 'translation')) return;
  const loader = localeLoaders[`./locales/${code}.json`];
  if (!loader) return;
  try {
    const mod = await loader();
    const bundle = ((mod as { default?: Record<string, unknown> }).default ?? mod) || en;
    i18n.addResourceBundle(code, 'translation', bundle, true, true);
  } catch (err) {
    console.warn(`Failed to lazy-load locale "${code}":`, err);
  }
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

if (initialLanguage !== 'en') {
  void loadLocale(initialLanguage);
}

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
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lng;
      document.documentElement.dir = lng === 'ar' ? 'rtl' : 'ltr';
    }
    const initialSwitch = i18n.changeLanguage(lng);
    await loadLocale(lng);
    await initialSwitch;
    if (i18n.language === lng && lng !== 'en') {
      await i18n.changeLanguage(lng);
    }
  } catch (err) {
    console.warn('Failed to switch language:', err);
  }
};

export default i18n;
