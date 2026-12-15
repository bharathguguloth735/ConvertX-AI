/**
 * @fileoverview Accessible Language Switcher Dropdown Component.
 * Allows users to switch between 8 officially supported global languages.
 * Synchronizes with i18next and dynamically updates document directionality (LTR/RTL).
 */
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Globe } from 'lucide-react';
import { SUPPORTED_LANGUAGES, changeLanguage } from '@/i18n/config';

/**
 * Props for configuring the `LanguageSelector` component.
 */
export interface LanguageSelectorProps {
  /**
   * Optional custom CSS class name applied to container.
   */
  className?: string;
}

/**
 * `LanguageSelector` Component
 *
 * Renders an accessible language selection dropdown with native language labels,
 * screen reader accessibility, and automatic document language attribute syncing.
 *
 * @param {LanguageSelectorProps} props - Component properties.
 * @returns {React.ReactElement} The accessible language selector dropdown.
 *
 * @example
 * ```tsx
 * import { LanguageSelector } from '@/components/LanguageSelector';
 *
 * const Header = () => (
 *   <div className="flex items-center gap-4">
 *     <LanguageSelector />
 *   </div>
 * );
 * ```
 */
export const LanguageSelector: React.FC<LanguageSelectorProps> = ({ className = '' }) => {
  const { i18n } = useTranslation();

  return (
    <div className={`relative inline-flex items-center ${className}`}>
      <label htmlFor="language-selector" className="sr-only">
        Select Language
      </label>
      <div className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
        <Globe className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
        <select
          id="language-selector"
          value={i18n.language}
          onChange={(e) => changeLanguage(e.target.value)}
          className="bg-transparent border-none text-xs focus:ring-0 focus:outline-none cursor-pointer"
        >
          {SUPPORTED_LANGUAGES.map((lang) => (
            <option key={lang.code} value={lang.code} className="dark:bg-slate-800 dark:text-white">
              {lang.native} ({lang.label})
            </option>
          ))}
        </select>
      </div>
    </div>
  );
};

export default LanguageSelector;
