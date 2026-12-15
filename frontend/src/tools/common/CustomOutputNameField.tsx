import React from 'react';
import { useTranslation } from 'react-i18next';
import { ShieldCheck, RotateCcw } from 'lucide-react';

/**
 * Sanitizes a filename by stripping invalid filesystem characters:
 * \ / : * ? " < > | and control characters.
 */
export function sanitizeFilenameInput(input: string): string {
  // Strip ASCII control chars (0x00-0x1F) & forbidden filesystem characters
  // eslint-disable-next-line no-control-regex
  return input.replace(/[\\/:*?"<>|\x00-\x1F]/g, '');
}

/**
 * Builds the final safe output filename with the proper extension.
 * Ensures the extension is not duplicated (e.g. avoids .pdf.pdf).
 */
export function buildFinalFilename(
  customName: string | undefined | null,
  fallbackName: string,
  targetExt: string
): string {
  const cleanExt = targetExt.toLowerCase().replace(/^\./, '').trim();
  const raw = (customName && customName.trim().length > 0 ? customName.trim() : fallbackName.trim());
  const sanitized = sanitizeFilenameInput(raw);

  // If sanitized is empty after cleaning, use fallback
  const base = sanitized.length > 0 ? sanitized : sanitizeFilenameInput(fallbackName);

  // Remove existing extension if present at the end
  const regex = new RegExp(`\\.${cleanExt}$`, 'i');
  const cleanBase = base.replace(regex, '');

  return `${cleanBase}.${cleanExt}`;
}

export interface CustomOutputNameFieldProps {
  /** The current value of the custom filename */
  value: string;
  /** Callback fired when the user edits the name */
  onChange: (value: string) => void;
  /** Target file extension, with or without leading dot (e.g. 'pdf' or '.docx') */
  extension: string;
  /** Input placeholder */
  placeholder?: string;
  /** Section label (defaults to 'Custom Output Name') */
  label?: string;
  /** Subtitle or badge text (defaults to 'Auto-sanitized') */
  badgeText?: string;
  /** Default filename for reset */
  defaultName?: string;
  /** Callback to restore default name */
  onResetDefault?: () => void;
  /** Optional container className */
  className?: string;
  /** Disabled state */
  disabled?: boolean;
}

export const CustomOutputNameField: React.FC<CustomOutputNameFieldProps> = ({
  value,
  onChange,
  extension,
  placeholder,
  label,
  badgeText,
  defaultName,
  onResetDefault,
  className = '',
  disabled = false,
}) => {
  const { t } = useTranslation();
  const displayLabel = label || t('common.customOutputName', 'Custom Output Name');
  const displayBadgeText = badgeText || t('common.autoSanitized', 'Auto-sanitized');
  const cleanExt = extension.toLowerCase().replace(/^\./, '').trim() || 'pdf';
  const effectivePlaceholder = placeholder || defaultName || `output_document.${cleanExt}`;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const sanitized = sanitizeFilenameInput(raw);
    onChange(sanitized);
  };

  const handleBlur = () => {
    // If empty on blur and a default was provided, optionally restore it
    if (!value.trim() && defaultName) {
      onChange(defaultName);
    }
  };

  const isCustomized = Boolean(value.trim() && defaultName && value.trim() !== defaultName.trim());

  return (
    <div className={`p-3.5 rounded-2xl bg-slate-50/90 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-2 transition-all ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <span className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-1.5 whitespace-nowrap">
          <span>{displayLabel}</span>
        </span>
        <div className="flex items-center gap-2 shrink-0">
          {isCustomized && onResetDefault && (
            <button
              type="button"
              onClick={onResetDefault}
              className="text-[11px] text-brand-600 dark:text-brand-400 hover:text-brand-700 dark:hover:text-brand-300 flex items-center gap-1 font-semibold hover:underline cursor-pointer whitespace-nowrap"
              title={t('common.reset', 'Reset')}
            >
              <RotateCcw className="w-3 h-3 shrink-0" />
              <span>{t('common.reset', 'Reset')}</span>
            </button>
          )}
          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono flex items-center gap-1 whitespace-nowrap">
            <ShieldCheck className="w-3 h-3 text-emerald-500 shrink-0" />
            <span>{displayBadgeText}</span>
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 min-w-0">
        <input
          type="text"
          value={value}
          onChange={handleChange}
          onBlur={handleBlur}
          placeholder={effectivePlaceholder}
          disabled={disabled}
          className="min-w-0 flex-1 px-3 py-2 text-xs font-mono font-medium rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all placeholder:text-slate-400 dark:placeholder:text-slate-500 disabled:opacity-50"
        />
        <span className="px-2.5 py-1.5 rounded-xl bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-mono text-xs font-bold shrink-0 select-none">
          .{cleanExt}
        </span>
      </div>
    </div>
  );
};

export default CustomOutputNameField;
