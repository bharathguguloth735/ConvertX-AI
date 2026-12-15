/**
 * @fileoverview Responsive viewport detection and client preference hooks.
 * Provides real-time media query listeners for responsive layouts, screen geometry, and dark mode state.
 */

import { useState, useEffect, useCallback } from 'react';

/**
 * `useMobileDetect` custom hook
 *
 * Evaluates whether the current window viewport width falls below a specified pixel breakpoint,
 * automatically updating its return value whenever window resize or orientation changes occur.
 * Includes server-side rendering (SSR) protection by safely querying `window` existence.
 *
 * @param {number} [breakpoint=768] - Viewport width threshold in pixels. Defaults to `768` (standard tablet/mobile boundary).
 * @returns {boolean} `true` if the current screen width is strictly less than `breakpoint`, `false` otherwise.
 *
 * @example
 * ```tsx
 * const NavigationBar: React.FC = () => {
 *   const isMobile = useMobileDetect(768);
 *   return isMobile ? <MobileDrawer /> : <DesktopNavbar />;
 * };
 * ```
 */
export const useMobileDetect = (breakpoint = 768): boolean => {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < breakpoint : false
  );

  useEffect(() => {
    const mql = window.matchMedia(`(max-width: ${breakpoint - 1}px)`);
    const handler = (e: MediaQueryListEvent | MediaQueryList) => setIsMobile(e.matches);
    handler(mql);
    mql.addEventListener('change', handler as (e: MediaQueryListEvent) => void);
    return () => mql.removeEventListener('change', handler as (e: MediaQueryListEvent) => void);
  }, [breakpoint]);

  return isMobile;
};

/**
 * `useScreenSize` custom hook
 *
 * Subscribes to window `resize` events and returns the dynamic inner width and height
 * of the browser window.
 *
 * @returns {{ width: number; height: number }} An object containing current viewport `width` and `height` in pixels.
 *
 * @example
 * ```tsx
 * const CanvasEditor: React.FC = () => {
 *   const { width, height } = useScreenSize();
 *   return <div>Canvas viewport: {width} x {height}</div>;
 * };
 * ```
 */
export const useScreenSize = (): { width: number; height: number } => {
  const [size, setSize] = useState({
    width: typeof window !== 'undefined' ? window.innerWidth : 1024,
    height: typeof window !== 'undefined' ? window.innerHeight : 768,
  });

  useEffect(() => {
    const handler = () => setSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', handler);
    return () => window.removeEventListener('resize', handler);
  }, []);

  return size;
};

/**
 * `useDarkMode` custom hook
 *
 * Manages client dark mode preference with bi-directional synchronization:
 * 1. Checks `localStorage` for explicit user override (`convertxai-dark-mode`).
 * 2. Falls back to OS-level system preference via `prefers-color-scheme: dark`.
 * 3. Applies the `.dark` class to `document.documentElement` for Tailwind CSS dark styling.
 *
 * @returns {{ dark: boolean; toggle: () => void }} Current dark theme boolean flag and interactive toggle callback.
 *
 * @example
 * ```tsx
 * const ThemeButton: React.FC = () => {
 *   const { dark, toggle } = useDarkMode();
 *   return (
 *     <button onClick={toggle} aria-label="Toggle dark theme">
 *       {dark ? 'Switch to Light' : 'Switch to Dark'}
 *     </button>
 *   );
 * };
 * ```
 */
export const useDarkMode = (): { dark: boolean; toggle: () => void } => {
  const [dark, setDark] = useState(() => {
    if (typeof window === 'undefined') return true;
    const saved = localStorage.getItem('convertxai-dark-mode');
    if (saved !== null) return saved === 'true';
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  const toggle = useCallback(() => {
    setDark((prev) => {
      const next = !prev;
      localStorage.setItem('convertxai-dark-mode', String(next));
      return next;
    });
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (dark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [dark]);

  return { dark, toggle };
};
