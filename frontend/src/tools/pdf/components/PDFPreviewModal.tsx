import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  FileText,
  Grid,
} from 'lucide-react';
import {
  fetchPdfPageGridThumbnails,
  PdfPageThumb,
} from '@/utils/pdfPageGrid';
import { PDFPageGrid } from './PDFPageGrid';

export interface PDFPreviewModalProps {
  isOpen: boolean;
  title: string;
  previewUrl: string | null;
  file?: Blob | File | null;
  sizeBytes?: number;
  pageCount?: number | null;
  badgeText?: string;
  currentIndex?: number;
  totalCount?: number;
  initialView?: 'grid' | 'document';
  onPrev?: () => void;
  onNext?: () => void;
  onOpenInNewTab: () => void;
  onClose: () => void;
  openInNewTabLabel?: string;
}

/**
 * Interactive modal for inspecting a PDF document before or after merging,
 * defaulting to an inline visual Page Grid with document reader toggle,
 * sequence navigation, and full Page Grid new-tab launch.
 */
export const PDFPreviewModal: React.FC<PDFPreviewModalProps> = ({
  isOpen,
  title,
  previewUrl,
  file,
  sizeBytes,
  pageCount,
  badgeText,
  currentIndex,
  totalCount,
  initialView = 'grid',
  onPrev,
  onNext,
  onOpenInNewTab,
  onClose,
  openInNewTabLabel = 'Open in New Tab',
}) => {
  const [viewMode, setViewMode] = useState<'grid' | 'document'>(initialView);
  const [pages, setPages] = useState<PdfPageThumb[]>([]);
  const [resolvedPageCount, setResolvedPageCount] = useState<number>(pageCount || 1);
  const [isLoadingPages, setIsLoadingPages] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      setViewMode(initialView);
    }
  }, [isOpen, title, previewUrl, initialView]);

  useEffect(() => {
    if (typeof pageCount === 'number' && pageCount > 0) {
      setResolvedPageCount(pageCount);
    }
  }, [pageCount]);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setPages([]);
    setIsLoadingPages(true);

    void fetchPdfPageGridThumbnails({
      file,
      filename: title,
      previewUrl,
      initialPageCount: pageCount,
      dpi: 110,
      maxPages: 60,
    })
      .then((res) => {
        if (cancelled) return;
        setPages(res.pages);
        if (res.totalPages > 0) {
          setResolvedPageCount(res.totalPages);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingPages(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, file, previewUrl, title]);

  if (!isOpen) return null;

  const hasSequenceNav =
    typeof currentIndex === 'number' &&
    typeof totalCount === 'number' &&
    totalCount > 1;
  const displayedPageCount = pageCount && pageCount > 0 ? pageCount : resolvedPageCount;

  const modalMarkup = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`PDF Preview: ${title}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[9999] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-6 overflow-y-auto"
    >
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl max-w-4xl w-full max-h-[92vh] sm:max-h-[88vh] flex flex-col border border-slate-200 dark:border-slate-800 overflow-hidden">
        {/* Modal Header */}
        <div className="px-3.5 sm:px-5 py-3 sm:py-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3 bg-white dark:bg-slate-900 flex-shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 w-full sm:w-auto sm:flex-1">
            <div className="w-9 h-9 rounded-xl bg-brand-50 dark:bg-brand-950/60 border border-brand-200 dark:border-brand-800 flex items-center justify-center text-brand-600 dark:text-brand-400 shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                {badgeText && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-800 shrink-0">
                    {badgeText}
                  </span>
                )}
                <h3
                  className="font-bold text-slate-900 dark:text-white text-sm sm:text-base truncate max-w-full sm:max-w-md"
                  title={title}
                >
                  {title}
                </h3>
              </div>
              <div className="flex items-center flex-wrap gap-2 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                {typeof sizeBytes === 'number' && (
                  <span>{(sizeBytes / 1024 / 1024).toFixed(2)} MB</span>
                )}
                {displayedPageCount > 0 && (
                  <span>
                    • {displayedPageCount} {displayedPageCount === 1 ? 'Page' : 'Pages'}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="w-full sm:w-auto min-w-0 flex items-center justify-between sm:justify-end gap-2 flex-wrap">
            {/* View Mode Toggle: Page Grid vs Document View */}
            <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-700 text-[11px] font-bold shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer inline-flex items-center gap-1 whitespace-nowrap ${
                  viewMode === 'grid'
                    ? 'bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-300 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Grid className="w-3 h-3 shrink-0" />
                <span>Page Grid</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('document')}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer inline-flex items-center gap-1 whitespace-nowrap ${
                  viewMode === 'document'
                    ? 'bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-300 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <FileText className="w-3 h-3 shrink-0" />
                <span>Document</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenInNewTab}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title="Open full Page Grid in a dedicated browser tab"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              <span>{openInNewTabLabel}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              title="Close preview (Esc)"
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Viewer Body: Page Grid (Default) vs Document Reader */}
        <div className="p-3 sm:p-4 bg-slate-100 dark:bg-slate-950 flex-1 min-h-0 flex flex-col items-center overflow-y-auto">
          {viewMode === 'grid' ? (
            <div
              role="region"
              aria-label={`PDF Viewer - ${title}`}
              className="w-full my-auto flex flex-col gap-2"
            >
              <PDFPageGrid
                pages={pages}
                totalPages={displayedPageCount}
                isLoading={isLoadingPages}
                maxHeightClassName="max-h-none"
                documentTitle={title}
              />
              {displayedPageCount > pages.length && pages.length > 0 && (
                <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
                  Showing pages 1–{pages.length} of {displayedPageCount}. Click{' '}
                  <button
                    type="button"
                    onClick={onOpenInNewTab}
                    className="font-bold text-brand-600 dark:text-brand-400 hover:underline cursor-pointer"
                  >
                    {openInNewTabLabel}
                  </button>{' '}
                  to view all pages in full Page Grid.
                </p>
              )}
            </div>
          ) : previewUrl ? (
            <iframe
              src={previewUrl}
              title={`PDF Viewer - ${title}`}
              className="w-full h-[56vh] sm:h-[62vh] rounded-xl border border-slate-200 dark:border-slate-800 bg-white shadow-inner"
            />
          ) : (
            <div className="text-center p-8 space-y-3 text-slate-500 dark:text-slate-400">
              <FileText className="w-10 h-10 mx-auto text-slate-400" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Preview ready to open
              </p>
              <button
                type="button"
                onClick={onOpenInNewTab}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-bold cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{openInNewTabLabel}</span>
              </button>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-4 sm:px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3 flex-shrink-0">
          {hasSequenceNav ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={(currentIndex ?? 0) <= 0}
                onClick={onPrev}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Previous PDF</span>
              </button>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 px-1">
                {(currentIndex ?? 0) + 1} / {totalCount}
              </span>
              <button
                type="button"
                disabled={(currentIndex ?? 0) >= (totalCount ?? 1) - 1}
                onClick={onNext}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Next PDF</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Click any page tile to zoom, or open full{' '}
              <button
                type="button"
                onClick={onOpenInNewTab}
                className="font-bold text-brand-600 dark:text-brand-400 hover:underline cursor-pointer"
              >
                {openInNewTabLabel}
              </button>
              .
            </span>
          )}

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer ml-auto"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(modalMarkup, document.body);
  }
  return modalMarkup;
};
