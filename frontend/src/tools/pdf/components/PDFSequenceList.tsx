import React from 'react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { Plus, X, ArrowUp, ArrowDown, FileText, Eye, ExternalLink } from 'lucide-react';

export interface PDFSequenceListProps {
  files: File[];
  onMoveFile: (index: number, direction: 'up' | 'down') => void;
  onRemoveFile: (index: number) => void;
  onPreviewFile?: (index: number) => void;
  onOpenInNewTab?: (index: number) => void;
  onClearAll: () => void;
  onTriggerAddMore: () => void;
}

export const PDFSequenceList: React.FC<PDFSequenceListProps> = ({
  files,
  onMoveFile,
  onRemoveFile,
  onPreviewFile,
  onOpenInNewTab,
  onClearAll,
  onTriggerAddMore,
}) => {
  const { t } = useTranslation();

  return (
    <div className="space-y-4">
      {/* File List Header */}
      <div className="flex flex-wrap items-start sm:items-center justify-between gap-3 pb-1">
        <div className="min-w-0 flex-1 basis-[220px]">
          <h3 className="text-base sm:text-lg font-bold text-slate-800 dark:text-slate-100 leading-snug">
            {t('pdfMerger.documentSequence', 'Document Sequence')} ({files.length} {files.length === 1 ? 'PDF' : 'PDFs'})
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
            {t('pdfMerger.orderNotice', 'Files will be merged in the exact order shown below. Open to preview or use arrows to reorder.')}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={onTriggerAddMore}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-brand-200 dark:border-brand-800 bg-brand-50/80 dark:bg-brand-950/40 text-brand-700 dark:text-brand-300 hover:bg-brand-100 text-xs font-bold transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>{t('pdfMerger.addMore', 'Add More')}</span>
          </button>
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <X className="w-3.5 h-3.5 shrink-0" />
            <span>{t('pdfMerger.clearAll', 'Clear All')}</span>
          </button>
        </div>
      </div>

      {/* Draggable/Reorderable Sequence Cards */}
      <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
        {files.map((file, index) => (
          <motion.div
            key={`${file.name}-${index}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-2xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3 border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs hover:border-brand-300 dark:hover:border-brand-700 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-[200px] flex-1 basis-[240px]">
              <div className="w-8 h-8 rounded-xl bg-brand-50 dark:bg-slate-800 border border-brand-200 dark:border-slate-700 flex items-center justify-center font-bold text-xs font-mono text-brand-700 dark:text-brand-400 shrink-0">
                {index + 1}
              </div>

              <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 shrink-0">
                <FileText className="w-5 h-5 text-brand-600 dark:text-brand-400" />
              </div>

              <div className="flex-1 min-w-0">
                <p className="text-slate-900 dark:text-white font-bold text-sm truncate" title={file.name}>
                  {file.name}
                </p>
                <p className="text-slate-500 dark:text-slate-400 text-xs font-mono whitespace-nowrap">
                  {(file.size / 1024 / 1024).toFixed(2)} MB
                </p>
              </div>
            </div>

            {/* Open Preview / New Tab & Move Up / Down / Remove Buttons */}
            <div className="flex items-center gap-1 shrink-0 ml-auto">
              {onPreviewFile && (
                <button
                  type="button"
                  onClick={() => onPreviewFile(index)}
                  aria-label={`Open ${file.name}`}
                  title="Open & preview PDF before merge"
                  className="px-2.5 py-1.5 rounded-lg border border-brand-200 dark:border-brand-800 bg-brand-50/80 dark:bg-brand-950/50 hover:bg-brand-100 dark:hover:bg-brand-900/60 text-brand-700 dark:text-brand-300 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Eye className="w-3.5 h-3.5 shrink-0" />
                  <span>{t('pdfMerger.openPdf', 'Open')}</span>
                </button>
              )}
              {onOpenInNewTab && (
                <button
                  type="button"
                  onClick={() => onOpenInNewTab(index)}
                  aria-label={`Open ${file.name} in new tab`}
                  title={t('pdfMerger.openInNewTab', 'Open in New Tab')}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-brand-50 dark:hover:bg-brand-950/50 hover:border-brand-200 dark:hover:border-brand-800 text-slate-600 dark:text-slate-300 hover:text-brand-700 dark:hover:text-brand-300 transition-colors cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onMoveFile(index, 'up')}
                disabled={index === 0}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer ml-0.5"
                title="Move up"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onMoveFile(index, 'down')}
                disabled={index === files.length - 1}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                title="Move down"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onRemoveFile(index)}
                className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/60 hover:bg-red-100 dark:hover:bg-red-900/60 text-red-600 dark:text-red-400 cursor-pointer ml-0.5"
                title="Remove file"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
};
