import { create } from 'zustand';

export type ThemeMode = 'light' | 'dark' | 'system';
export type FontSize = 'normal' | 'large' | 'compact' | 'xlarge';
export type BackgroundStyle = 'default' | 'aurora' | 'cyber' | 'minimal' | 'mesh';

interface ThemeState {
  theme: ThemeMode;
  isDark: boolean;
  fontSize: FontSize;
  fontScale: number;
  zoom: number;
  bgStyle: BackgroundStyle;
  highContrast: boolean;
  darkContrast: boolean;
  highlightLinks: boolean;
  invertColors: boolean;
  highSaturation: boolean;
  largeCursor: boolean;
  soundEffects: boolean;
  reducedMotion: boolean;
  autoDownload: boolean;
  preferLocalProcessing: boolean;
  isHubOpen: boolean;
  showOnboarding: boolean;

  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setFontSize: (size: FontSize) => void;
  setFontScale: (scale: number) => void;
  setZoom: (zoom: number) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  resetZoom: () => void;
  setBgStyle: (style: BackgroundStyle) => void;
  setHighContrast: (enabled: boolean) => void;
  setDarkContrast: (enabled: boolean) => void;
  setHighlightLinks: (enabled: boolean) => void;
  setInvertColors: (enabled: boolean) => void;
  setHighSaturation: (enabled: boolean) => void;
  setLargeCursor: (enabled: boolean) => void;
  setSoundEffects: (enabled: boolean) => void;
  setReducedMotion: (enabled: boolean) => void;
  setAutoDownload: (enabled: boolean) => void;
  setPreferLocalProcessing: (enabled: boolean) => void;
  setHubOpen: (open: boolean) => void;
  toggleHub: () => void;
  setShowOnboarding: (show: boolean) => void;
  resetAllPreferences: () => void;
  initTheme: () => void;
}

const STORAGE_KEY = 'convertx_theme';
const STORAGE_PREFS_KEY = 'convertx_user_preferences';

function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function applyDomTheme(isDark: boolean) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const currentlyDark = root.classList.contains('dark');
  if (isDark && !currentlyDark) {
    root.classList.add('dark');
  } else if (!isDark && currentlyDark) {
    root.classList.remove('dark');
  }
}

let hasAppliedCustomDomPrefs = false;
let hasLoadedA11yCss = false;

function ensureAccessibilityThemesCss() {
  if (hasLoadedA11yCss || typeof document === 'undefined') return;
  hasLoadedA11yCss = true;
  void import('@/styles/accessibilityThemes.css');
}

function applyDomPreferences(
  fontSize: FontSize,
  fontScale: number,
  reducedMotion: boolean,
  zoom: number,
  bgStyle: BackgroundStyle,
  highContrast: boolean,
  darkContrast: boolean = false,
  highlightLinks: boolean = false,
  invertColors: boolean = false,
  highSaturation: boolean = false,
  largeCursor: boolean = false
) {
  if (typeof document === 'undefined') return;

  const isDefault =
    fontSize === 'normal' &&
    fontScale === 100 &&
    !reducedMotion &&
    zoom === 100 &&
    bgStyle === 'default' &&
    !highContrast &&
    !darkContrast &&
    !highlightLinks &&
    !invertColors &&
    !highSaturation &&
    !largeCursor;

  if (isDefault && !hasAppliedCustomDomPrefs) {
    return;
  }

  const root = document.documentElement;
  if (isDefault) {
    root.classList.remove(
      'text-size-normal',
      'text-size-large',
      'text-size-compact',
      'text-size-xlarge',
      'high-contrast',
      'dark-contrast',
      'highlight-links',
      'invert-colors',
      'high-saturation',
      'large-cursor',
      'reduce-motion'
    );
    root.style.removeProperty('--app-font-scale');
    root.style.fontSize = '';
    try {
      (root.style as any).zoom = '';
    } catch {
      root.style.removeProperty('--app-zoom-level');
    }
    root.removeAttribute('data-bg-style');
    hasAppliedCustomDomPrefs = false;
    return;
  }

  hasAppliedCustomDomPrefs = true;
  ensureAccessibilityThemesCss();

  // Font size classes
  root.classList.remove('text-size-normal', 'text-size-large', 'text-size-compact', 'text-size-xlarge');
  root.classList.add(`text-size-${fontSize}`);

  // Base font size scaling (Letter Sizer)
  if (fontScale !== 100) {
    root.style.setProperty('--app-font-scale', `${fontScale / 100}`);
    root.style.fontSize = `${(fontScale / 100) * 16}px`;
  } else {
    root.style.removeProperty('--app-font-scale');
    root.style.fontSize = '';
  }

  // Viewport Zoom In/Out (kept for API compatibility)
  if (zoom !== 100) {
    try {
      (root.style as any).zoom = `${zoom}%`;
    } catch {
      root.style.setProperty('--app-zoom-level', `${zoom / 100}`);
    }
  } else {
    try {
      (root.style as any).zoom = '';
    } catch {
      root.style.removeProperty('--app-zoom-level');
    }
  }

  // Background Ambiance
  if (bgStyle !== 'default') {
    root.setAttribute('data-bg-style', bgStyle);
  } else {
    root.removeAttribute('data-bg-style');
  }

  // Accessibility flags
  if (highContrast) root.classList.add('high-contrast');
  else root.classList.remove('high-contrast');

  if (darkContrast) root.classList.add('dark-contrast');
  else root.classList.remove('dark-contrast');

  if (highlightLinks) root.classList.add('highlight-links');
  else root.classList.remove('highlight-links');

  if (invertColors) root.classList.add('invert-colors');
  else root.classList.remove('invert-colors');

  if (highSaturation) root.classList.add('high-saturation');
  else root.classList.remove('high-saturation');

  if (largeCursor) root.classList.add('large-cursor');
  else root.classList.remove('large-cursor');

  if (reducedMotion) root.classList.add('reduce-motion');
  else root.classList.remove('reduce-motion');
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  theme: typeof window !== 'undefined' && localStorage.getItem(STORAGE_KEY)
    ? (localStorage.getItem(STORAGE_KEY) as ThemeMode)
    : 'system',
  isDark: typeof window !== 'undefined'
    ? (
      localStorage.getItem(STORAGE_KEY) === 'dark' ||
      (!localStorage.getItem(STORAGE_KEY) && getSystemPrefersDark()) ||
      (localStorage.getItem(STORAGE_KEY) === 'system' && getSystemPrefersDark())
    )
    : false,
  fontSize: 'normal',
  fontScale: 100,
  zoom: 100,
  bgStyle: 'default',
  highContrast: false,
  darkContrast: false,
  highlightLinks: false,
  invertColors: false,
  highSaturation: false,
  largeCursor: false,
  soundEffects: true,
  reducedMotion: false,
  autoDownload: true,
  preferLocalProcessing: true,
  isHubOpen: false,
  showOnboarding: false,

  setTheme: (theme: ThemeMode) => {
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // localStorage may fail in restricted/iframe environments
    }
    const isDark = theme === 'dark' || (theme === 'system' && getSystemPrefersDark());
    applyDomTheme(isDark);
    set({ theme, isDark });
  },

  toggleTheme: () => {
    const current = get().isDark;
    const nextTheme: ThemeMode = current ? 'light' : 'dark';
    get().setTheme(nextTheme);
  },

  setFontSize: (fontSize: FontSize) => {
    try {
      const prefs = JSON.parse(localStorage.getItem(STORAGE_PREFS_KEY) || '{}');
      prefs.fontSize = fontSize;
      localStorage.setItem(STORAGE_PREFS_KEY, JSON.stringify(prefs));
    } catch { }
    applyDomPreferences(
      fontSize,
      get().fontScale,
      get().reducedMotion,
      get().zoom,
      get().bgStyle,
      get().highContrast,
      get().darkContrast,
      get().highlightLinks,
      get().invertColors,
      get().highSaturation,
      get().largeCursor
    );
    set({ fontSize });
  },

  setFontScale: (fontScale: number) => {
    const clamped = Math.max(80, Math.min(140, fontScale));
    try {
      const prefs = JSON.parse(localStorage.getItem(STORAGE_PREFS_KEY) || '{}');
      prefs.fontScale = clamped;
      localStorage.setItem(STORAGE_PREFS_KEY, JSON.stringify(prefs));
    } catch { }
    applyDomPreferences(
      get().fontSize,
      clamped,
      get().reducedMotion,
      get().zoom,
      get().bgStyle,
      get().highContrast,
      get().darkContrast,
      get().highlightLinks,
      get().invertColors,
      get().highSaturation,
      get().largeCursor
    );
    set({ fontScale: clamped });
  },

  setZoom: (zoom: number) => {
    const clamped = Math.max(75, Math.min(150, zoom));
    try {
      const prefs = JSON.parse(localStorage.getItem(STORAGE_PREFS_KEY) || '{}');
      prefs.zoom = clamped;
      localStorage.setItem(STORAGE_PREFS_KEY, JSON.stringify(prefs));
    } catch { }
    applyDomPreferences(
      get().fontSize,
      get().fontScale,
      get().reducedMotion,
      clamped,
      get().bgStyle,
      get().highContrast,
      get().darkContrast,
      get().highlightLinks,
      get().invertColors,
      get().highSaturation,
      get().largeCursor
    );
    set({ zoom: clamped });
  },

  zoomIn: () => {
    const current = get().zoom;
    get().setZoom(current + 10);
  },

  zoomOut: () => {
    const current = get().zoom;
    get().setZoom(current - 10);
  },

  resetZoom: () => {
    get().setZoom(100);
  },

  setBgStyle: (bgStyle: BackgroundStyle) => {
    try {
      const prefs = JSON.parse(localStorage.getItem(STORAGE_PREFS_KEY) || '{}');
      prefs.bgStyle = bgStyle;
      localStorage.setItem(STORAGE_PREFS_KEY, JSON.stringify(prefs));
    } catch { }
    applyDomPreferences(
      get().fontSize,
      get().fontScale,
      get().reducedMotion,
      get().zoom,
      bgStyle,
      get().highContrast,
      get().darkContrast,
      get().highlightLinks,
      get().invertColors,
      get().highSaturation,
      get().largeCursor
    );
    set({ bgStyle });
  },

  setHighContrast: (highContrast: boolean) => {
    try {
      const prefs = JSON.parse(localStorage.getItem(STORAGE_PREFS_KEY) || '{}');
      prefs.highContrast = highContrast;
      localStorage.setItem(STORAGE_PREFS_KEY, JSON.stringify(prefs));
    } catch { }
    applyDomPreferences(
      get().fontSize,
      get().fontScale,
      get().reducedMotion,
      get().zoom,
      get().bgStyle,
      highContrast,
      get().darkContrast,
      get().highlightLinks,
      get().invertColors,
      get().highSaturation,
      get().largeCursor
    );
    set({ highContrast });
  },

  setDarkContrast: (darkContrast: boolean) => {
    try {
      const prefs = JSON.parse(localStorage.getItem(STORAGE_PREFS_KEY) || '{}');
      prefs.darkContrast = darkContrast;
      localStorage.setItem(STORAGE_PREFS_KEY, JSON.stringify(prefs));
    } catch { }
    applyDomPreferences(
      get().fontSize,
      get().fontScale,
      get().reducedMotion,
      get().zoom,
      get().bgStyle,
      get().highContrast,
      darkContrast,
      get().highlightLinks,
      get().invertColors,
      get().highSaturation,
      get().largeCursor
    );
    set({ darkContrast });
  },

  setHighlightLinks: (highlightLinks: boolean) => {
    try {
      const prefs = JSON.parse(localStorage.getItem(STORAGE_PREFS_KEY) || '{}');
      prefs.highlightLinks = highlightLinks;
      localStorage.setItem(STORAGE_PREFS_KEY, JSON.stringify(prefs));
    } catch { }
    applyDomPreferences(
      get().fontSize,
      get().fontScale,
      get().reducedMotion,
      get().zoom,
      get().bgStyle,
      get().highContrast,
      get().darkContrast,
      highlightLinks,
      get().invertColors,
      get().highSaturation,
      get().largeCursor
    );
    set({ highlightLinks });
  },

  setInvertColors: (invertColors: boolean) => {
    try {
      const prefs = JSON.parse(localStorage.getItem(STORAGE_PREFS_KEY) || '{}');
      prefs.invertColors = invertColors;
      localStorage.setItem(STORAGE_PREFS_KEY, JSON.stringify(prefs));
    } catch { }
    applyDomPreferences(
      get().fontSize,
      get().fontScale,
      get().reducedMotion,
      get().zoom,
      get().bgStyle,
      get().highContrast,
      get().darkContrast,
      get().highlightLinks,
      invertColors,
      get().highSaturation,
      get().largeCursor
    );
    set({ invertColors });
  },

  setHighSaturation: (highSaturation: boolean) => {
    try {
      const prefs = JSON.parse(localStorage.getItem(STORAGE_PREFS_KEY) || '{}');
      prefs.highSaturation = highSaturation;
      localStorage.setItem(STORAGE_PREFS_KEY, JSON.stringify(prefs));
    } catch { }
    applyDomPreferences(
      get().fontSize,
      get().fontScale,
      get().reducedMotion,
      get().zoom,
      get().bgStyle,
      get().highContrast,
      get().darkContrast,
      get().highlightLinks,
      get().invertColors,
      highSaturation,
      get().largeCursor
    );
    set({ highSaturation });
  },

  setLargeCursor: (largeCursor: boolean) => {
    try {
      const prefs = JSON.parse(localStorage.getItem(STORAGE_PREFS_KEY) || '{}');
      prefs.largeCursor = largeCursor;
      localStorage.setItem(STORAGE_PREFS_KEY, JSON.stringify(prefs));
    } catch { }
    applyDomPreferences(
      get().fontSize,
      get().fontScale,
      get().reducedMotion,
      get().zoom,
      get().bgStyle,
      get().highContrast,
      get().darkContrast,
      get().highlightLinks,
      get().invertColors,
      get().highSaturation,
      largeCursor
    );
    set({ largeCursor });
  },

  setSoundEffects: (soundEffects: boolean) => {
    try {
      const prefs = JSON.parse(localStorage.getItem(STORAGE_PREFS_KEY) || '{}');
      prefs.soundEffects = soundEffects;
      localStorage.setItem(STORAGE_PREFS_KEY, JSON.stringify(prefs));
    } catch { }
    set({ soundEffects });
  },

  setReducedMotion: (reducedMotion: boolean) => {
    try {
      const prefs = JSON.parse(localStorage.getItem(STORAGE_PREFS_KEY) || '{}');
      prefs.reducedMotion = reducedMotion;
      localStorage.setItem(STORAGE_PREFS_KEY, JSON.stringify(prefs));
    } catch { }
    applyDomPreferences(
      get().fontSize,
      get().fontScale,
      reducedMotion,
      get().zoom,
      get().bgStyle,
      get().highContrast,
      get().darkContrast,
      get().highlightLinks,
      get().invertColors,
      get().highSaturation,
      get().largeCursor
    );
    set({ reducedMotion });
  },

  setAutoDownload: (autoDownload: boolean) => {
    try {
      const prefs = JSON.parse(localStorage.getItem(STORAGE_PREFS_KEY) || '{}');
      prefs.autoDownload = autoDownload;
      localStorage.setItem(STORAGE_PREFS_KEY, JSON.stringify(prefs));
    } catch { }
    set({ autoDownload });
  },

  setPreferLocalProcessing: (preferLocalProcessing: boolean) => {
    try {
      const prefs = JSON.parse(localStorage.getItem(STORAGE_PREFS_KEY) || '{}');
      prefs.preferLocalProcessing = preferLocalProcessing;
      localStorage.setItem(STORAGE_PREFS_KEY, JSON.stringify(prefs));
    } catch { }
    set({ preferLocalProcessing });
  },

  setHubOpen: (isHubOpen: boolean) => {
    set({ isHubOpen });
  },

  toggleHub: () => {
    set({ isHubOpen: !get().isHubOpen });
  },

  setShowOnboarding: (showOnboarding: boolean) => {
    set({ showOnboarding });
  },

  resetAllPreferences: () => {
    get().setTheme('light');
    get().setFontSize('normal');
    get().setFontScale(100);
    get().setZoom(100);
    get().setBgStyle('default');
    get().setHighContrast(false);
    get().setDarkContrast(false);
    get().setHighlightLinks(false);
    get().setInvertColors(false);
    get().setHighSaturation(false);
    get().setLargeCursor(false);
    get().setReducedMotion(false);
    get().setSoundEffects(true);
    get().setAutoDownload(true);
    get().setPreferLocalProcessing(true);
  },

  initTheme: () => {
    let savedTheme: ThemeMode = 'system';
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored === 'light' || stored === 'dark' || stored === 'system') {
        savedTheme = stored;
      }
    } catch { }

    let fontSize: FontSize = 'normal';
    let fontScale = 100;
    let zoom = 100;
    let bgStyle: BackgroundStyle = 'default';
    let highContrast = false;
    let darkContrast = false;
    let highlightLinks = false;
    let invertColors = false;
    let highSaturation = false;
    let largeCursor = false;
    let soundEffects = true;
    let reducedMotion = false;
    let autoDownload = true;
    let preferLocalProcessing = true;

    try {
      const prefs = JSON.parse(localStorage.getItem(STORAGE_PREFS_KEY) || '{}');
      if (prefs.fontSize) fontSize = prefs.fontSize;
      if (typeof prefs.fontScale === 'number') fontScale = prefs.fontScale;
      if (typeof prefs.zoom === 'number') zoom = prefs.zoom;
      if (prefs.bgStyle) bgStyle = prefs.bgStyle;
      if (typeof prefs.highContrast === 'boolean') highContrast = prefs.highContrast;
      // Auto-heal any stale high contrast from localStorage to prevent harsh rectangular wireframes
      if (prefs.highContrast) {
        prefs.highContrast = false;
        highContrast = false;
        try {
          localStorage.setItem(STORAGE_PREFS_KEY, JSON.stringify(prefs));
        } catch { }
      }
      if (typeof prefs.darkContrast === 'boolean') darkContrast = prefs.darkContrast;
      if (typeof prefs.highlightLinks === 'boolean') highlightLinks = prefs.highlightLinks;
      if (typeof prefs.invertColors === 'boolean') invertColors = prefs.invertColors;
      if (typeof prefs.highSaturation === 'boolean') highSaturation = prefs.highSaturation;
      if (typeof prefs.largeCursor === 'boolean') largeCursor = prefs.largeCursor;
      if (typeof prefs.soundEffects === 'boolean') soundEffects = prefs.soundEffects;
      if (typeof prefs.reducedMotion === 'boolean') reducedMotion = prefs.reducedMotion;
      if (typeof prefs.autoDownload === 'boolean') autoDownload = prefs.autoDownload;
      if (typeof prefs.preferLocalProcessing === 'boolean') preferLocalProcessing = prefs.preferLocalProcessing;
    } catch { }

    const isDark = savedTheme === 'dark' || (savedTheme === 'system' && getSystemPrefersDark());
    applyDomTheme(isDark);
    applyDomPreferences(
      fontSize,
      fontScale,
      reducedMotion,
      zoom,
      bgStyle,
      highContrast,
      darkContrast,
      highlightLinks,
      invertColors,
      highSaturation,
      largeCursor
    );

    set({
      theme: savedTheme,
      isDark,
      fontSize,
      fontScale,
      zoom,
      bgStyle,
      highContrast,
      darkContrast,
      highlightLinks,
      invertColors,
      highSaturation,
      largeCursor,
      soundEffects,
      reducedMotion,
      autoDownload,
      preferLocalProcessing,
      isHubOpen: false,
    });

    // Listen to OS theme changes if user selected 'system'
    if (typeof window !== 'undefined' && window.matchMedia) {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const listener = (e: MediaQueryListEvent) => {
        if (get().theme === 'system') {
          const dark = e.matches;
          applyDomTheme(dark);
          set({ isDark: dark });
        }
      };
      mediaQuery.addEventListener?.('change', listener);
    }
  },
}));
