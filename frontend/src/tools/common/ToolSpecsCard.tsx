import React from 'react';
import { useTranslation } from 'react-i18next';
import { Zap } from 'lucide-react';

export interface ToolSpecsCardProps {
  acceptedFormats: string[];
  limitText?: string;
  maxSizeMB?: number | string;
  engineName?: string;
}

export const ToolSpecsCard: React.FC<ToolSpecsCardProps> = ({
  acceptedFormats,
  limitText,
  maxSizeMB,
  engineName,
}) => {
  const { t } = useTranslation();

  return (
    <div className="rounded-2xl bg-slate-50/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 p-3 sm:p-3.5 space-y-1.5">
      <div className="flex items-start justify-between gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
        <span className="shrink-0 whitespace-nowrap text-slate-500 dark:text-slate-400">
          {t('toolDetails.acceptedFormats', 'Accepted Formats')}
        </span>
        <span className="min-w-0 text-right text-slate-700 dark:text-slate-200 text-[11px] sm:text-xs font-bold leading-snug break-words">
          {acceptedFormats.slice(0, 5).join(', ')}
        </span>
      </div>
      <div className="flex items-start justify-between gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
        <span className="shrink-0 whitespace-nowrap text-slate-500 dark:text-slate-400">
          {t('toolDetails.specifications', 'Specifications')}
        </span>
        <span className="min-w-0 text-right text-slate-700 dark:text-slate-200 text-[11px] sm:text-xs font-medium leading-snug break-words">
          {limitText || (maxSizeMB ? `${t('common.max', 'Max')} ${maxSizeMB}MB • ${t('toolDetails.losslessQuality', 'Lossless Quality')}` : t('toolDetails.losslessQuality', 'Lossless Quality'))}
        </span>
      </div>
      <div className="flex items-start justify-between gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
        <span className="shrink-0 whitespace-nowrap text-slate-500 dark:text-slate-400">
          {t('toolDetails.processingEngine', 'Processing Engine')}
        </span>
        <span className="min-w-0 text-right text-brand-600 dark:text-brand-400 font-semibold text-[11px] sm:text-xs leading-snug">
          <Zap className="inline-block w-3.5 h-3.5 mr-1 -mt-0.5 text-brand-600 dark:text-brand-400 shrink-0" />
          <span>{engineName || t('toolDetails.losslessEngine', 'Lossless 64-bit Engine')}</span>
        </span>
      </div>
    </div>
  );
};
