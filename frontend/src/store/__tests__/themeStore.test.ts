import { describe, it, expect, beforeEach } from 'vitest';
import { useThemeStore } from '../themeStore';

describe('themeStore & user preferences', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove(
      'dark',
      'text-size-normal',
      'text-size-large',
      'text-size-compact',
      'reduce-motion'
    );
    useThemeStore.setState({
      theme: 'light',
      isDark: false,
      fontSize: 'normal',
      reducedMotion: false,
      autoDownload: true,
      preferLocalProcessing: true,
    });
  });

  it('initializes with default light theme and preferences', () => {
    const state = useThemeStore.getState();
    expect(state.theme).toBe('light');
    expect(state.isDark).toBe(false);
    expect(state.fontSize).toBe('normal');
    expect(state.reducedMotion).toBe(false);
    expect(state.autoDownload).toBe(true);
  });

  it('sets dark theme and adds dark class to documentElement', () => {
    useThemeStore.getState().setTheme('dark');
    expect(useThemeStore.getState().theme).toBe('dark');
    expect(useThemeStore.getState().isDark).toBe(true);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('convertx_theme')).toBe('dark');
  });

  it('toggles theme between light and dark', () => {
    expect(useThemeStore.getState().isDark).toBe(false);

    useThemeStore.getState().toggleTheme();
    expect(useThemeStore.getState().isDark).toBe(true);
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    useThemeStore.getState().toggleTheme();
    expect(useThemeStore.getState().isDark).toBe(false);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('updates and persists font size and reduced motion preferences', () => {
    useThemeStore.getState().setFontSize('large');
    expect(useThemeStore.getState().fontSize).toBe('large');
    expect(document.documentElement.classList.contains('text-size-large')).toBe(true);

    useThemeStore.getState().setReducedMotion(true);
    expect(useThemeStore.getState().reducedMotion).toBe(true);
    expect(document.documentElement.classList.contains('reduce-motion')).toBe(true);

    const stored = JSON.parse(localStorage.getItem('convertx_user_preferences') || '{}');
    expect(stored.fontSize).toBe('large');
    expect(stored.reducedMotion).toBe(true);
  });

  it('restores stored preferences during initTheme', () => {
    localStorage.setItem('convertx_theme', 'dark');
    localStorage.setItem(
      'convertx_user_preferences',
      JSON.stringify({ fontSize: 'compact', reducedMotion: true, autoDownload: false })
    );

    useThemeStore.getState().initTheme();

    expect(useThemeStore.getState().theme).toBe('dark');
    expect(useThemeStore.getState().isDark).toBe(true);
    expect(useThemeStore.getState().fontSize).toBe('compact');
    expect(useThemeStore.getState().reducedMotion).toBe(true);
    expect(useThemeStore.getState().autoDownload).toBe(false);
  });

  it('manages onboarding walkthrough display state', () => {
    expect(useThemeStore.getState().showOnboarding).toBe(false);
    useThemeStore.getState().setShowOnboarding(true);
    expect(useThemeStore.getState().showOnboarding).toBe(true);
    useThemeStore.getState().setShowOnboarding(false);
    expect(useThemeStore.getState().showOnboarding).toBe(false);
  });
});
