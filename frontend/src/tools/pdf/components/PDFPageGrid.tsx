import React, { useState } from 'react';
import {
  FileText,
  ZoomIn,
  X,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from 'lucide-react';
import { PdfPageThumb, resolvePageImageSrc } from '@/utils/pdfPageGrid';

export interface PDFPageGridProps {
  pages: PdfPageThumb[];
  totalPages: number;
  isLoading?: boolean;
  emptyLabel?: string;
  columnsClassName?: string;
  maxHeightClassName?: string;
  documentTitle?: string;
}

export const PDFPageGrid: React.FC<PDFPageGridProps> = ({
  pages,
  totalPages,
  isLoading = false,
  emptyLabel = 'No pages available to display.',
  columnsClassName,
  maxHeightClassName = 'max-h-[58vh] sm:max-h-[62vh]',
  documentTitle,
}) => {
  const [failedImages, setFailedImages] = useState<Set<number>>(new Set());
  const [zoomedPageNum, setZoomedPageNum] = useState<number | null>(null);

  const effectivePages: PdfPageThumb[] =
    pages.length > 0
      ? pages
      : Array.from({ length: Math.max(1, totalPages || 1) }, (_, idx) => ({
          page_number: idx + 1,
        }));

  const gridCols =
    columnsClassName ||
    (effectivePages.length === 1
      ? 'grid-cols-1 max-w-[260px] mx-auto'
      : effectivePages.length === 2
        ? 'grid-cols-2 max-w-[500px] mx-auto'
        : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4');

  const zoomedPage = zoomedPageNum
    ? effectivePages.find((p) => p.page_number === zoomedPageNum) || null
    : null;
  const zoomedIdx = zoomedPageNum
    ? effectivePages.findIndex((p) => p.page_number === zoomedPageNum)
    : -1;

  if (isLoading && pages.length === 0) {
    return (
      <div className="w-full min-h-[260px] flex flex-col items-center justify-center gap-3 py-10 text-slate-500 dark:text-slate-400">
        <Loader2 className="w-8 h-8 animate-spin text-brand-600 dark:text-brand-400" />
        <p className="text-xs sm:text-sm font-semibold">
          Rendering page grid{documentTitle ? ` for ${documentTitle}` : ''}...
        </p>
      </div>
    );
  }

  if (effectivePages.length === 0) {
    return (
      <div className="w-full min-h-[240px] flex flex-col items-center justify-center gap-2 py-8 text-slate-500 dark:text-slate-400">
        <FileText className="w-8 h-8 text-slate-400" />
        <p className="text-sm font-medium">{emptyLabel}</p>
      </div>
    );
  }

  return (
    <>
      <div className={`w-full overflow-y-auto pr-1 ${maxHeightClassName}`} data-testid="pdf-page-grid">
        <div className={`grid gap-3 sm:gap-3.5 ${gridCols}`}>
          {effectivePages.map((page) => {
            const pageNum = page.page_number;
            const imgSrc = !failedImages.has(pageNum)
              ? resolvePageImageSrc(page.image_data)
              : null;

            return (
              <button
                key={pageNum}
                type="button"
                onClick={() => setZoomedPageNum(pageNum)}
                aria-label={`Inspect Page ${pageNum}`}
                className="group relative rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-brand-400 dark:hover:border-brand-500 hover:ring-2 hover:ring-brand-500/20 shadow-xs hover:shadow-md transition-all overflow-hidden flex flex-col text-left cursor-pointer"
              >
                <div className="aspect-[3/4] w-full bg-slate-50 dark:bg-slate-900/70 flex items-center justify-center relative overflow-hidden p-1.5 border-b border-slate-100 dark:border-slate-700/80">
                  {imgSrc ? (
                    <img
                      src={imgSrc}
                      alt={`Page ${pageNum}`}
                      className="w-full h-full object-contain rounded transition-transform duration-150 group-hover:scale-[1.02]"
                      loading="lazy"
                      onError={() => {
                        setFailedImages((prev) => new Set(prev).add(pageNum));
                      }}
                    />
                  ) : (
                    <div className="w-full h-full rounded-lg bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 flex flex-col items-center justify-center p-2 text-center select-none">
                      <div className="w-9 h-9 rounded-lg bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-400 flex items-center justify-center mb-1.5 shadow-2xs">
                        <FileText className="w-4 h-4" />
                      </div>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        Page {pageNum}
                      </span>
                      <span className="text-[10px] text-slate-400 mt-0.5">
                        {totalPages > 0 ? `of ${totalPages}` : 'Preview'}
                      </span>
                    </div>
                  )}

                  <span className="absolute bottom-2 right-2 opacity-0 group-hover:opacity-100 p-1.5 rounded-lg bg-slate-900/80 text-white shadow-sm transition-opacity">
                    <ZoomIn className="w-3.5 h-3.5" />
                  </span>
                </div>

                <div className="px-2.5 py-1.5 flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800">
                  <span className="font-mono">Page {pageNum}</span>
                  {totalPages > 0 && (
                    <span className="text-[10px] text-slate-400 font-mono">
                      {pageNum}/{totalPages}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Single-Page Lightbox Overlay */}
      {zoomedPage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Page ${zoomedPage.page_number} Zoom Preview`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setZoomedPageNum(null);
          }}
          className="fixed inset-0 z-[10050] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="relative bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-md bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-800">
                  Page {zoomedPage.page_number} of {totalPages || effectivePages.length}
                </span>
                {documentTitle && (
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 truncate">
                    {documentTitle}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setZoomedPageNum(null)}
                aria-label="Close page zoom"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 bg-slate-100 dark:bg-slate-950 flex-1 overflow-auto flex items-center justify-center">
              {!failedImages.has(zoomedPage.page_number) &&
              resolvePageImageSrc(zoomedPage.image_data) ? (
                <img
                  src={resolvePageImageSrc(zoomedPage.image_data)!}
                  alt={`Page ${zoomedPage.page_number}`}
                  className="max-h-[70vh] w-auto object-contain rounded-lg shadow-md bg-white"
                />
              ) : (
                <div className="w-64 h-80 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex flex-col items-center justify-center gap-2 p-6 text-center shadow-sm">
                  <FileText className="w-10 h-10 text-brand-500" />
                  <span className="font-bold text-slate-900 dark:text-white">
                    Page {zoomedPage.page_number}
                  </span>
                </div>
              )}
            </div>

            {effectivePages.length > 1 && (
              <div className="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 bg-white dark:bg-slate-900">
                <button
                  type="button"
                  disabled={zoomedIdx <= 0}
                  onClick={() => setZoomedPageNum(effectivePages[zoomedIdx - 1].page_number)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Previous Page</span>
                </button>
                <button
                  type="button"
                  disabled={zoomedIdx >= effectivePages.length - 1}
                  onClick={() => setZoomedPageNum(effectivePages[zoomedIdx + 1].page_number)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Next Page</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
