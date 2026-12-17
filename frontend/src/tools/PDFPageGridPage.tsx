import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Grid,
  FileText,
  Download,
  ArrowLeft,
  Loader2,
  LayoutGrid,
  Columns3,
} from 'lucide-react';
import {
  fetchPdfPageGridThumbnails,
  loadPdfGridHandoff,
  PdfGridHandoffEntry,
  PdfPageThumb,
} from '@/utils/pdfPageGrid';
import { PDFPageGrid } from './pdf/components/PDFPageGrid';
import { getDownloadUrlWithToken, getOpenUrlWithToken } from '@/utils/downloadHelper';

export const PDFPageGridPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const handoffId = searchParams.get('id') || '';

  const [entry, setEntry] = useState<PdfGridHandoffEntry | null>(null);
  const [isInitializing, setIsInitializing] = useState<boolean>(true);
  const [pages, setPages] = useState<PdfPageThumb[]>([]);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [isLoadingPages, setIsLoadingPages] = useState<boolean>(false);
  const [density, setDensity] = useState<'compact' | 'large'>('compact');
  const [viewMode, setViewMode] = useState<'grid' | 'document'>('grid');

  useEffect(() => {
    let cancelled = false;
    if (!handoffId) {
      setIsInitializing(false);
      return;
    }

    setIsInitializing(true);
    void loadPdfGridHandoff(handoffId)
      .then((loaded) => {
        if (cancelled) return;
        setEntry(loaded);
        if (loaded?.preloadedPages && loaded.preloadedPages.length > 0) {
          setPages(loaded.preloadedPages);
        }
        if (loaded?.pageCount && loaded.pageCount > 0) {
          setTotalPages(loaded.pageCount);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsInitializing(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [handoffId]);

  const blobObjectUrl = useMemo(() => {
    if (entry?.blob) {
      return URL.createObjectURL(entry.blob);
    }
    return null;
  }, [entry?.blob]);

  useEffect(() => {
    return () => {
      if (blobObjectUrl) {
        URL.revokeObjectURL(blobObjectUrl);
      }
    };
  }, [blobObjectUrl]);

  const downloadDocumentUrl =
    blobObjectUrl || (entry?.downloadUrl ? getDownloadUrlWithToken(entry.downloadUrl, entry.title) : null);
  const viewerDocumentUrl =
    blobObjectUrl || (entry?.downloadUrl ? getOpenUrlWithToken(entry.downloadUrl, entry.title) : null);

  useEffect(() => {
    if (!entry) return;
    let cancelled = false;
    setIsLoadingPages(true);

    void fetchPdfPageGridThumbnails({
      file: entry.blob,
      filename: entry.title,
      previewUrl: entry.downloadUrl,
      initialPageCount: entry.pageCount,
      dpi: 130,
      startPage: 1,
      maxPages: 60,
    })
      .then((res) => {
        if (cancelled) return;
        setPages(res.pages);
        if (res.totalPages > 0) {
          setTotalPages(res.totalPages);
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
  }, [entry]);

  const handleLoadMorePages = async () => {
    if (!entry || isLoadingPages || pages.length >= totalPages) return;
    setIsLoadingPages(true);
    try {
      const nextStart = pages.length + 1;
      const res = await fetchPdfPageGridThumbnails({
        file: entry.blob,
        filename: entry.title,
        previewUrl: entry.downloadUrl,
        initialPageCount: totalPages,
        dpi: 130,
        startPage: nextStart,
        maxPages: 60,
      });
      setPages((prev) => {
        const existingNums = new Set(prev.map((p) => p.page_number));
        const merged = [...prev];
        for (const p of res.pages) {
          if (!existingNums.has(p.page_number)) {
            merged.push(p);
          }
        }
        return merged.sort((a, b) => a.page_number - b.page_number);
      });
    } finally {
      setIsLoadingPages(false);
    }
  };

  if (isInitializing) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center gap-3 p-6">
        <Loader2 className="w-9 h-9 animate-spin text-brand-600" />
        <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
          Loading PDF Page Grid...
        </p>
      </div>
    );
  }

  if (!entry) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-400 flex items-center justify-center mx-auto">
            <Grid className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-black text-slate-900 dark:text-white">
            PDF Page Grid Session Expired
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            This local preview tab could not find an active document session. Return to Merge PDF and open the document again.
          </p>
          <Link
            to="/tools/pdf/merge"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shadow-sm transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Merge PDF</span>
          </Link>
        </div>
      </div>
    );
  }

  const columnsClassName =
    density === 'large'
      ? totalPages === 1
        ? 'grid-cols-1 max-w-[320px] mx-auto'
        : 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4'
      : totalPages === 1
        ? 'grid-cols-1 max-w-[260px] mx-auto'
        : totalPages === 2
          ? 'grid-cols-2 max-w-[520px] mx-auto'
          : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Top Page Grid Toolbar */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 py-2.5 sm:py-3 overflow-x-clip">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 w-full lg:w-auto lg:flex-1">
            <Link
              to="/tools/pdf/merge"
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors shrink-0"
              title="Back to Merge PDF"
              aria-label="Back to Merge PDF"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                {entry.badgeText && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-800 shrink-0">
                    {entry.badgeText}
                  </span>
                )}
                <h1 className="text-sm sm:text-base font-black text-slate-900 dark:text-white truncate" title={entry.title}>
                  {entry.title}
                </h1>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5 truncate">
                {typeof entry.sizeBytes === 'number'
                  ? `${(entry.sizeBytes / 1024 / 1024).toFixed(2)} MB • `
                  : ''}
                {totalPages} {totalPages === 1 ? 'Page' : 'Pages'} • Full Page Grid
              </p>
            </div>
          </div>

          <div
            data-testid="page-grid-toolbar-controls"
            className="w-full lg:w-auto min-w-0 flex flex-wrap items-center justify-between sm:justify-start lg:justify-end gap-2"
          >
            {/* Grid Density Selector */}
            {viewMode === 'grid' && (
              <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-700 text-[11px] font-bold shrink-0">
                <button
                  type="button"
                  onClick={() => setDensity('compact')}
                  className={`px-2 sm:px-2.5 py-1 rounded-lg transition cursor-pointer inline-flex items-center gap-1 whitespace-nowrap ${
                    density === 'compact'
                      ? 'bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-300 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <LayoutGrid className="w-3 h-3 shrink-0" />
                  <span>Compact</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDensity('large')}
                  className={`px-2 sm:px-2.5 py-1 rounded-lg transition cursor-pointer inline-flex items-center gap-1 whitespace-nowrap ${
                    density === 'large'
                      ? 'bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-300 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Columns3 className="w-3 h-3 shrink-0" />
                  <span>Large</span>
                </button>
              </div>
            )}

            {/* Page Grid / Document Switcher */}
            <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-700 text-[11px] font-bold shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`px-2 sm:px-2.5 py-1 rounded-lg transition cursor-pointer inline-flex items-center gap-1 whitespace-nowrap ${
                  viewMode === 'grid'
                    ? 'bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-300 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Grid className="w-3 h-3 shrink-0" />
                <span>Page Grid</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('document')}
                className={`px-2 sm:px-2.5 py-1 rounded-lg transition cursor-pointer inline-flex items-center gap-1 whitespace-nowrap ${
                  viewMode === 'document'
                    ? 'bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-300 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <FileText className="w-3 h-3 shrink-0" />
                <span>Raw PDF</span>
              </button>
            </div>

            {downloadDocumentUrl && (
              <a
                href={downloadDocumentUrl}
                download={entry.title}
                className="w-full sm:w-auto sm:ml-auto lg:ml-0 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shadow-xs transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>Download PDF</span>
              </a>
            )}
          </div>
        </div>
      </header>

      {/* Main Page Grid Canvas */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 pt-4 pb-24 sm:px-6 sm:pt-6 lg:pb-8">
        {viewMode === 'grid' ? (
          <div className="space-y-4">
            <PDFPageGrid
              pages={pages}
              totalPages={totalPages}
              isLoading={isLoadingPages}
              columnsClassName={columnsClassName}
              maxHeightClassName="max-h-none"
              documentTitle={entry.title}
            />
            {pages.length < totalPages && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  disabled={isLoadingPages}
                  onClick={handleLoadMorePages}
                  className="px-5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-brand-400 text-xs font-bold text-slate-700 dark:text-slate-200 shadow-xs transition-colors cursor-pointer disabled:opacity-50 inline-flex items-center gap-2"
                >
                  {isLoadingPages ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Rendering Remaining Pages...</span>
                    </>
                  ) : (
                    <span>
                      Load Next Pages ({pages.length} of {totalPages} shown)
                    </span>
                  )}
                </button>
              </div>
            )}
          </div>
        ) : viewerDocumentUrl ? (
          <iframe
            src={viewerDocumentUrl}
            title={`PDF Viewer - ${entry.title}`}
            className="w-full h-[calc(100vh-15rem)] sm:h-[calc(100vh-13rem)] lg:h-[82vh] min-h-[400px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white shadow-sm"
          />
        ) : (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
            Raw PDF stream unavailable in this tab. Switch back to Page Grid.
          </div>
        )}
      </main>
    </div>
  );
};

export default PDFPageGridPage;
