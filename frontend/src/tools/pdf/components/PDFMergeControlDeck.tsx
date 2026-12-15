import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  Layers, Download, Loader2, RefreshCw, ShieldCheck, Lock, AlertCircle
} from 'lucide-react';
import { CustomOutputNameField } from '@/tools/common/CustomOutputNameField';
import { PDFPresetSelector, MergePresetType } from './PDFPresetSelector';

export interface PDFMergeControlDeckProps {
  files: File[];
  preset: MergePresetType;
  onPresetChange: (preset: MergePresetType) => void;
  customFilename: string;
  onFilenameChange: (name: string) => void;
  uploading: boolean;
  uploadPercent: number;
  onProcess: () => void;
  onReset: () => void;
}

export const PDFMergeControlDeck: React.FC<PDFMergeControlDeckProps> = ({
  files,
  preset,
  onPresetChange,
  customFilename,
  onFilenameChange,
  uploading,
  uploadPercent,
  onProcess,
  onReset,
}) => {
  const { t } = useTranslation();
  const totalSizeBytes = files.reduce((acc, f) => acc + f.size, 0);

  return (
    <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xl p-4 sm:p-5 space-y-3.5">
      {/* 1. Tool Identity Header */}
      <div className="flex items-start gap-3">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-brand-600 to-brand-500 text-white flex items-center justify-center text-2xl flex-shrink-0 shadow-2xs">
          <Layers className="w-6 h-6 text-white" />
        </div>
        <div className="min-w-0">
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight leading-tight">
            {t('pdfMerger.title', 'Merge PDF Files')}
          </h2>
          <p className="text-slate-500 dark:text-slate-400 text-xs mt-0.5 leading-relaxed">
            {t('pdfMerger.subtitle', 'Combine multiple PDF documents into a single structured, high-quality PDF in seconds')}
          </p>
        </div>
      </div>

      {/* 2. PARAMETERS & OPTIONS */}
      <div className="space-y-4">
        <PDFPresetSelector preset={preset} onChange={onPresetChange} />

        {/* Custom Output Filename */}
        <CustomOutputNameField
          value={customFilename}
          onChange={onFilenameChange}
          extension="pdf"
          defaultName="merged_document.pdf"
          placeholder="merged_document.pdf"
          onResetDefault={() => onFilenameChange('merged_document.pdf')}
        />
      </div>

      {/* 3. QUEUE STATS */}
      {files.length > 0 && (
        <div className="grid grid-cols-2 gap-2 text-center text-xs font-mono">
          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80">
            <div className="text-slate-400 dark:text-slate-400 text-[10px] uppercase">
              {t('pdfMerger.selectedFiles', 'Selected Files')}
            </div>
            <div className="text-slate-900 dark:text-white font-black text-base mt-0.5">
              {files.length} {files.length === 1 ? t('pdfMerger.fileSingular', 'File') : t('pdfMerger.filesPlural', 'Files')}
            </div>
          </div>
          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80">
            <div className="text-slate-400 dark:text-slate-400 text-[10px] uppercase">
              {t('pdfMerger.combinedSize', 'Combined Size')}
            </div>
            <div className="text-slate-900 dark:text-white font-black text-base mt-0.5">
              {(totalSizeBytes / 1024 / 1024).toFixed(2)} MB
            </div>
          </div>
        </div>
      )}

      {/* 4. PRIMARY MERGE ACTION BUTTON */}
      <div className="space-y-3">
        <button
          type="button"
          onClick={onProcess}
          disabled={files.length < 2 || uploading}
          className={`w-full py-4 px-6 rounded-2xl font-black text-sm uppercase tracking-wider flex items-center justify-center gap-3 transition-all shadow-md cursor-pointer ${
            files.length >= 2 && !uploading
              ? 'bg-gradient-to-r from-brand-600 via-brand-600 to-brand-700 hover:from-brand-500 hover:to-brand-600 text-white shadow-brand-500/25 active:scale-[0.98]'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-600 cursor-not-allowed border border-slate-200 dark:border-slate-700 shadow-none'
          }`}
        >
          {uploading ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>
                {t('pdfMerger.mergingBtn', 'Merging PDFs...')} {uploadPercent > 0 ? `${uploadPercent}%` : ''}
              </span>
            </>
          ) : (
            <>
              <Download className="w-5 h-5" />
              <span>{t('pdfMerger.mergeBtn', 'Merge PDF Now')}</span>
            </>
          )}
        </button>

        {files.length < 2 && files.length > 0 && (
          <div className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 text-center flex items-center justify-center gap-1.5 bg-amber-50 dark:bg-amber-950/30 py-1.5 px-3 rounded-xl border border-amber-200 dark:border-amber-900/60">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{t('pdfMerger.minFilesNotice', '⚠️ Please add at least 1 more PDF to merge')}</span>
          </div>
        )}

        {files.length > 0 && (
          <button
            type="button"
            onClick={onReset}
            disabled={uploading}
            className="w-full py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Reset & Start Over</span>
          </button>
        )}
      </div>

      {/* 5. Security & Assurance Badges */}
      <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-400 font-medium">
        <span className="flex items-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
          <span>256-bit SSL</span>
        </span>
        <span className="flex items-center gap-1">
          <Lock className="w-3.5 h-3.5 text-brand-500" />
          <span>Zero-Retention</span>
        </span>
      </div>
    </div>
  );
};
