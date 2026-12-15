import React, { useEffect } from 'react';
import { Sun, Moon } from 'lucide-react';
import { useThemeStore } from '@/store/themeStore';

/**
 * Properties for configuring the `ThemeToggle` button component.
 */
export interface ThemeToggleProps {
  /**
   * Optional custom CSS class name to append to the toggle button.
   */
  className?: string;
}

/**
 * `ThemeToggle` Component
 *
 * Provides a standardized, accessible toggle button for switching between
 * light and dark theme modes. Integrates with Zustand `themeStore` to synchronize
 * theme state, apply HTML root classes, and persist preference to `localStorage`.
 *
 * @param {ThemeToggleProps} props - Component properties.
 * @returns {React.ReactElement} The accessible theme switcher button.
 *
 * @example
 * ```tsx
 * import { ThemeToggle } from '@/components/ThemeToggle';
 *
 * const Header = () => (
 *   <header className="flex justify-between items-center p-4">
 *     <Logo />
 *     <ThemeToggle className="ml-auto" />
 *   </header>
 * );
 * ```
 */
export const ThemeToggle: React.FC<ThemeToggleProps> = ({ className = '' }) => {
  const { isDark, toggleTheme, initTheme } = useThemeStore();

  useEffect(() => {
    initTheme();
  }, [initTheme]);

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={`relative inline-flex items-center justify-center w-9 h-9 rounded-xl border transition-all duration-200 cursor-pointer ${
        isDark
          ? 'bg-slate-800 text-amber-400 border-slate-700 hover:bg-slate-700 hover:border-slate-600 shadow-xs'
          : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900 hover:bg-slate-50 shadow-xs'
      } ${className}`}
    >
      {isDark ? (
        <Sun className="w-4 h-4 transition-transform duration-200 rotate-0 hover:rotate-45" />
      ) : (
        <Moon className="w-4 h-4 transition-transform duration-200 -rotate-12 hover:rotate-0" />
      )}
    </button>
  );
};

export default ThemeToggle;
