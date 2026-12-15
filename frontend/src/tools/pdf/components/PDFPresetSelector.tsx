import React from 'react';
import { useTranslation } from 'react-i18next';
import { Sliders } from 'lucide-react';

export type MergePresetType = 'standard' | 'print' | 'compact';

export interface PDFPresetSelectorProps {
  preset: MergePresetType;
  onChange: (preset: MergePresetType) => void;
}

export const PDFPresetSelector: React.FC<PDFPresetSelectorProps> = ({
  preset,
  onChange,
}) => {
  const { t } = useTranslation();

  const presets = [
    {
      id: 'standard' as const,
      label: t('pdfMerger.standard', 'Standard'),
      desc: t('pdfMerger.lossless', 'Lossless'),
    },
    {
      id: 'print' as const,
      label: t('pdfMerger.printReady', 'Print Ready'),
      desc: t('pdfMerger.fullDpi', 'Full DPI'),
    },
    {
      id: 'compact' as const,
      label: t('pdfMerger.webEmail', 'Web & Email'),
      desc: t('pdfMerger.lightweight', 'Lightweight'),
    },
  ];

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] sm:text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
        <span className="inline-flex items-center gap-1.5 text-brand-600 dark:text-brand-400 whitespace-nowrap shrink-0">
          <Sliders className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400 shrink-0" />
          <span>{t('pdfMerger.parameters', 'Parameters & Options')}</span>
        </span>
        <span className="inline-flex items-center whitespace-nowrap shrink-0 text-[10px] font-mono font-bold text-brand-700 dark:text-brand-300 bg-brand-50 dark:bg-brand-950/60 px-2 py-0.5 rounded-lg border border-brand-200 dark:border-brand-800">
          {t('pdfMerger.preset', 'Preset')}:{' '}
          {preset === 'standard'
            ? t('pdfMerger.standard', 'Standard')
            : preset === 'print'
            ? t('pdfMerger.printReady', 'Print Ready')
            : t('pdfMerger.webEmail', 'Web & Email')}
        </span>
      </div>

      <div className="space-y-1.5">
        <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
          {t('pdfMerger.optimizationPresets', 'Merge Optimization Presets')}
        </span>
        <div className="grid grid-cols-1 min-[340px]:grid-cols-3 gap-2">
          {presets.map((p) => {
            const isSelected = preset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onChange(p.id)}
                className={`px-1.5 sm:px-2 py-2.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center min-w-0 ${
                  isSelected
                    ? 'bg-brand-50 dark:bg-brand-950/60 border-brand-500 text-brand-700 dark:text-brand-300 ring-2 ring-brand-500/20 shadow-2xs'
                    : 'bg-white dark:bg-slate-800/80 border-slate-200/90 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50/60 dark:hover:bg-slate-700/80'
                }`}
              >
                <span className="text-[11px] sm:text-xs font-extrabold tracking-tight leading-tight whitespace-nowrap">{p.label}</span>
                <span className="text-[10px] text-slate-400 dark:text-slate-400 mt-0.5 whitespace-nowrap">{p.desc}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
