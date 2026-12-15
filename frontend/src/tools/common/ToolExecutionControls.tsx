// ConvertXAI — Reusable Tool Execution & Progress Component
import React from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { Loader2, Scissors, Zap, RefreshCw, AlertCircle } from 'lucide-react';

export interface ToolExecutionControlsProps {
  file: File | null;
  uploading: boolean;
  uploadPercent: number;
  processButtonText?: string;
  defaultButtonText: string;
  onProcess: () => void;
  error: string | null;
}

export const ToolExecutionControls: React.FC<ToolExecutionControlsProps> = ({
  file,
  uploading,
  uploadPercent,
  processButtonText,
  defaultButtonText,
  onProcess,
  error,
}) => {
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      {/* Primary Execution Button */}
      <div className="space-y-3 pt-1">
        <button
          id="process-btn"
          onClick={onProcess}
          disabled={!file || uploading}
          className={`w-full px-5 py-3.5 sm:py-4 text-base font-black flex items-center justify-center gap-3 rounded-2xl shadow-lg transition-all overflow-hidden ${!file
            ? 'bg-slate-200 text-slate-500 cursor-not-allowed border border-slate-300 shadow-none'
            : 'btn-primary shadow-brand-500/25 hover:shadow-brand-500/40 hover:scale-[1.01] cursor-pointer'
            }`}
        >
          {uploading ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin shrink-0" />
              <span>
                {uploadPercent < 30
                  ? t('common.ingesting', 'Ingesting File...')
                  : uploadPercent < 65
                    ? t('common.transforming', 'Transforming...')
                    : uploadPercent < 90
                      ? t('common.optimizing', 'Optimizing...')
                      : t('common.finalizing', 'Finalizing...')}{' '}
                ({uploadPercent}%)
              </span>
            </>
          ) : (
            <>
              <span className="inline-flex items-center gap-2.5 min-w-0">
                <Scissors className="w-5 h-5 shrink-0" />
                <span className="truncate">{processButtonText || defaultButtonText}</span>
              </span>
              <span className="hidden sm:inline-flex items-center shrink-0 ml-auto text-[10px] uppercase font-mono px-2.5 py-1 rounded-lg bg-white/20 text-white font-bold border border-white/15">
                Enter ↵
              </span>
            </>
          )}
        </button>

        {/* Multi-Phase Progress Bar */}
        {uploading && (
          <div className="space-y-2 pt-1">
            <div className="w-full bg-slate-100 border border-slate-200 rounded-full h-2.5 overflow-hidden p-0.5">
              <motion.div
                className="h-full rounded-full bg-gradient-to-r from-brand-500 via-indigo-500 to-emerald-400"
                initial={{ width: 0 }}
                animate={{ width: `${Math.max(uploadPercent, 10)}%` }}
                transition={{ duration: 0.3 }}
              />
            </div>
            <div className="flex justify-between items-center text-xs text-slate-500 font-mono">
              <span className="inline-flex items-center gap-1.5">
                {uploadPercent < 30 ? (
                  <>
                    <Zap className="w-3.5 h-3.5 text-amber-500 animate-pulse" />
                    <span>{t('common.phase1', 'Phase 1/3: Ingestion')}</span>
                  </>
                ) : uploadPercent < 70 ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 text-blue-500 animate-spin" />
                    <span>{t('common.phase2', 'Phase 2/3: Engine Processing')}</span>
                  </>
                ) : (
                  <>
                    <Zap className="w-3.5 h-3.5 text-emerald-500" />
                    <span>{t('common.phase3', 'Phase 3/3: Finalizing')}</span>
                  </>
                )}
              </span>
              <span className="text-brand-600 font-bold">{uploadPercent}%</span>
            </div>
          </div>
        )}
      </div>

      {/* Processing Error Card */}
      {error && (
        <div className="rounded-2xl p-4 border border-red-200 bg-red-50/90 flex items-start gap-3 shadow-xs">
          <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="text-red-700 font-bold text-sm">Processing Failed</p>
            <p className="text-red-600 text-xs mt-1">{error}</p>
          </div>
        </div>
      )}
    </div>
  );
};

export default ToolExecutionControls;
