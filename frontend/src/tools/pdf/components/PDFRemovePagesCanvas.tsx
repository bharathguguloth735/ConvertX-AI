import React, { useEffect, useRef, useState } from 'react';
import { Trash2, Check, FileText, AlertTriangle, Loader2 } from 'lucide-react';
import apiClient from '@/api/client';
import { inspectPDFLocally } from '@/utils/clientPdfEngine';

export interface PDFRemovePagesCanvasProps {
  file: File;
  selectedPages: Set<number>;
  onTogglePage: (pageNumber: number) => void;
  onPageCountResolved?: (totalPages: number) => void;
}

interface RenderedThumb {
  page_number: number;
  image_data?: string;
}

/**
 * Parses a page selection string such as "1, 3-5" into a Set of 1-based page numbers.
 */
export function parsePageSelectionInput(text: string, maxPage?: number): Set<number> {
  const result = new Set<number>();
  for (const rawPart of text.split(',')) {
    const part = rawPart.trim();
    if (!part) continue;
    if (part.includes('-')) {
      const bounds = part.split('-').map((s) => parseInt(s.trim(), 10));
      if (bounds.length === 2 && !Number.isNaN(bounds[0]) && !Number.isNaN(bounds[1])) {
        const start = Math.max(1, Math.min(bounds[0], bounds[1]));
        const end = maxPage ? Math.min(maxPage, Math.max(bounds[0], bounds[1])) : Math.max(bounds[0], bounds[1]);
        for (let p = start; p <= end && result.size < 500; p++) {
          result.add(p);
        }
      }
    } else {
      const num = parseInt(part, 10);
      if (!Number.isNaN(num) && num >= 1 && (!maxPage || num <= maxPage)) {
        result.add(num);
      }
    }
  }
  return result;
}

/**
 * Formats a Set of 1-based page numbers cleanly into compact range notation (e.g. "2, 4-6").
 */
export function formatPageSelectionRanges(pages: Set<number>): string {
  const sorted = Array.from(pages).filter((n) => n >= 1).sort((a, b) => a - b);
  if (sorted.length === 0) return '';

  const tokens: string[] = [];
  let rangeStart = sorted[0];
  let prev = sorted[0];

  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === prev + 1) {
      prev = sorted[i];
    } else {
      tokens.push(rangeStart === prev ? `${rangeStart}` : `${rangeStart}-${prev}`);
      rangeStart = sorted[i];
      prev = sorted[i];
    }
  }
  tokens.push(rangeStart === prev ? `${rangeStart}` : `${rangeStart}-${prev}`);
  return tokens.join(', ');
}

export const PDFRemovePagesCanvas: React.FC<PDFRemovePagesCanvasProps> = ({
  file,
  selectedPages,
  onTogglePage,
  onPageCountResolved,
}) => {
  const [totalPages, setTotalPages] = useState<number>(1);
  const [thumbs, setThumbs] = useState<RenderedThumb[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const onPageCountResolvedRef = useRef(onPageCountResolved);
  onPageCountResolvedRef.current = onPageCountResolved;

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setThumbs([]);

    const loadPages = async () => {
      let resolvedCount = 1;
      try {
        const meta = await inspectPDFLocally(file);
        if (!cancelled && meta && meta.pageCount > 0) {
          resolvedCount = meta.pageCount;
          setTotalPages(resolvedCount);
          onPageCountResolvedRef.current?.(resolvedCount);
        }
      } catch {
        // Ignore local inspection fallback errors
      }

      try {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('dpi', '100');
        fd.append('max_pages', '40');
        const res = await apiClient.post('/pdf/render-preview', fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        if (!cancelled && res.data) {
          const srvCount = Number(res.data.page_count || res.data.pages?.length || resolvedCount);
          if (srvCount > 0) {
            setTotalPages(srvCount);
            onPageCountResolvedRef.current?.(srvCount);
          }
          if (Array.isArray(res.data.pages)) {
            setThumbs(res.data.pages);
          }
        }
      } catch {
        // Offline / preview failed: keep numbered page placeholders
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    void loadPages();
    return () => {
      cancelled = true;
    };
  }, [file]);

  const validSelectedCount = Array.from(selectedPages).filter(
    (p) => p >= 1 && p <= totalPages
  ).length;
  const remainingCount = Math.max(0, totalPages - validSelectedCount);

  return (
    <div className="space-y-4">
      {/* Live Document Page Stats Bar */}
      <div
        data-testid="remove-pages-stats-bar"
        className="grid grid-cols-3 gap-2.5 text-center"
      >
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-3 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Total Pages
          </div>
          <div className="text-base font-black text-slate-900 dark:text-white mt-0.5 font-mono">
            {totalPages}
          </div>
        </div>
        <div className="rounded-2xl bg-red-50/70 dark:bg-red-950/30 border border-red-200/80 dark:border-red-900/60 p-3 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-red-500">
            To Remove
          </div>
          <div className="text-base font-black text-red-600 dark:text-red-400 mt-0.5 font-mono">
            {validSelectedCount}
          </div>
        </div>
        <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/60 p-3 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">
            Remaining
          </div>
          <div className="text-base font-black text-emerald-700 dark:text-emerald-400 mt-0.5 font-mono">
            {remainingCount}
          </div>
        </div>
      </div>

      {/* Helpful Guard Notice for Single-Page or All-Pages Selected */}
      {totalPages <= 1 ? (
        <div
          data-testid="single-page-warning"
          className="rounded-2xl p-3.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs flex items-start gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">This PDF only has 1 page.</p>
            <p className="mt-0.5 leading-relaxed opacity-90">
              A PDF must keep at least 1 page. Replace with a multi-page PDF to remove unwanted pages.
            </p>
          </div>
        </div>
      ) : remainingCount === 0 && validSelectedCount > 0 ? (
        <div
          data-testid="all-pages-warning"
          className="rounded-2xl p-3.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs flex items-start gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">All {totalPages} pages are marked for removal.</p>
            <p className="mt-0.5 opacity-90">
              Please keep at least 1 page unselected so a valid PDF can be saved.
            </p>
          </div>
        </div>
      ) : null}

      {/* Visual Page Grid */}
      <div className="rounded-3xl bg-slate-950/95 border border-slate-800 p-4 shadow-2xl">
        <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-800">
          <span className="text-xs font-bold text-white">
            Click pages below to mark for removal
          </span>
          {isLoading && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-400">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-400" />
              <span>Rendering pages...</span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[460px] overflow-y-auto pr-1">
          {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => {
            const isMarked = selectedPages.has(pageNum);
            const thumb = thumbs.find((t) => t.page_number === pageNum);
            const imgSrc = thumb?.image_data
              ? thumb.image_data.startsWith('data:')
                ? thumb.image_data
                : `data:image/png;base64,${thumb.image_data}`
              : null;

            return (
              <button
                key={pageNum}
                type="button"
                onClick={() => onTogglePage(pageNum)}
                disabled={totalPages <= 1}
                aria-pressed={isMarked}
                aria-label={`Page ${pageNum}${isMarked ? ' marked for removal' : ''}`}
                className={`group rounded-2xl p-2 text-left border transition-all flex flex-col gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                  isMarked
                    ? 'bg-red-950/50 border-red-500 ring-2 ring-red-500/30'
                    : 'bg-slate-900 border-slate-700/80 hover:border-brand-400'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="text-[11px] font-mono font-bold text-slate-200">
                    Page {pageNum}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      isMarked
                        ? 'bg-red-600 text-white'
                        : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    }`}
                  >
                    {isMarked ? (
                      <>
                        <Trash2 className="w-2.5 h-2.5" />
                        <span>Remove</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-2.5 h-2.5" />
                        <span>Keep</span>
                      </>
                    )}
                  </span>
                </div>

                <div className="aspect-[3/4] w-full rounded-xl bg-white overflow-hidden flex items-center justify-center relative">
                  {imgSrc ? (
                    <img
                      src={imgSrc}
                      alt={`Page ${pageNum}`}
                      className={`w-full h-full object-contain transition-opacity ${
                        isMarked ? 'opacity-45' : 'opacity-100'
                      }`}
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center text-slate-400 p-2">
                      <FileText className="w-7 h-7 text-slate-300 mb-1" />
                      <span className="text-[10px] font-mono font-bold text-slate-500">
                        PAGE {pageNum}
                      </span>
                    </div>
                  )}

                  {isMarked && (
                    <div className="absolute inset-0 bg-red-600/20 flex items-center justify-center">
                      <div className="w-9 h-9 rounded-full bg-red-600 text-white flex items-center justify-center shadow-lg">
                        <Trash2 className="w-4 h-4" />
                      </div>
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
