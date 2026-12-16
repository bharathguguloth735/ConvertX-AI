// ConvertXAI — Reusable Tool Preview Stage Component
import React, { useEffect, useState } from 'react';
import {
  FileText,
  RefreshCw,
  X,
  Loader2,
  Zap,
  FileCode,
  CheckCircle,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  File as FileIcon,
  Eye,
  ExternalLink,
} from 'lucide-react';
import { MediaPreviewModal, openMediaSourceInNewTab } from './MediaPreviewModal';

export interface ToolPreviewStageProps {
  file: File;
  preview: string | null;
  activeFileType: string;
  pdfThumb: string | null;
  pdfPages?: Record<number, string>;
  currentPage?: number;
  onPageChange?: (page: number) => void;
  isLoadingPage?: boolean;
  onRequestPageRange?: (startPage: number, maxPages?: number) => void;
  pdfPageCount: number | null;
  isLoadingThumb: boolean;
  replaceInputRef: React.RefObject<HTMLInputElement | null>;
  acceptedMimeTypes: string;
  onReplaceFile: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onClear: () => void;
  isMediaPreviewOpen?: boolean;
  onMediaPreviewOpenChange?: (open: boolean) => void;
  canvasContent?: React.ReactNode | ((context: any) => React.ReactNode);
  canvasContext?: any;
}

export const ToolPreviewStage: React.FC<ToolPreviewStageProps> = ({
  file,
  preview,
  activeFileType,
  pdfThumb,
  pdfPages,
  currentPage,
  onPageChange,
  isLoadingPage = false,
  onRequestPageRange,
  pdfPageCount,
  isLoadingThumb,
  replaceInputRef,
  acceptedMimeTypes,
  onReplaceFile,
  onClear,
  isMediaPreviewOpen,
  onMediaPreviewOpenChange,
  canvasContent,
  canvasContext,
}) => {
  const [internalPage, setInternalPage] = useState<number>(1);
  const [viewMode, setViewMode] = useState<'single' | 'grid'>('single');
  const [pageInput, setPageInput] = useState<string>('1');
  const [internalMediaPreviewOpen, setInternalMediaPreviewOpen] = useState<boolean>(false);

  const isMediaTool = activeFileType === 'video' || activeFileType === 'audio';
  const mediaKind = activeFileType === 'audio' ? 'audio' : 'video';
  const resolvedMediaModalOpen = isMediaPreviewOpen ?? internalMediaPreviewOpen;
  const setMediaModalOpen = (open: boolean) => {
    if (onMediaPreviewOpenChange) {
      onMediaPreviewOpenChange(open);
    } else {
      setInternalMediaPreviewOpen(open);
    }
  };

  useEffect(() => {
    setInternalPage(1);
    setViewMode('single');
    setPageInput('1');
    setInternalMediaPreviewOpen(false);
  }, [file]);

  const resolvedPages: Record<number, string> = React.useMemo(() => {
    if (pdfPages && Object.keys(pdfPages).length > 0) {
      return pdfPages;
    }
    return pdfThumb ? { 1: pdfThumb } : {};
  }, [pdfPages, pdfThumb]);

  const totalPages = Math.max(pdfPageCount || 1, Object.keys(resolvedPages).length || 1);
  const activePage = Math.min(Math.max(currentPage ?? internalPage, 1), totalPages);
  const activeImage = resolvedPages[activePage] || (activePage === 1 ? pdfThumb : null) || null;
  const loadedPageCount = Object.keys(resolvedPages).length;

  useEffect(() => {
    setPageInput(String(activePage));
  }, [activePage]);

  const goToPage = (target: number) => {
    const clamped = Math.min(Math.max(1, target), totalPages);
    if (onPageChange) {
      onPageChange(clamped);
    } else {
      setInternalPage(clamped);
    }
  };

  const handlePageInputCommit = () => {
    const parsed = parseInt(pageInput, 10);
    if (!Number.isNaN(parsed)) {
      goToPage(parsed);
    } else {
      setPageInput(String(activePage));
    }
  };

  const handleToggleGrid = () => {
    const nextMode = viewMode === 'single' ? 'grid' : 'single';
    setViewMode(nextMode);
    if (nextMode === 'grid' && onRequestPageRange && loadedPageCount < totalPages) {
      // Preload first missing batch up to 25 pages cleanly when user opens verification grid
      let firstMissing = 1;
      for (let p = 1; p <= totalPages; p++) {
        if (!resolvedPages[p]) {
          firstMissing = p;
          break;
        }
      }
      onRequestPageRange(firstMissing, Math.min(20, totalPages - firstMissing + 1));
    }
  };

  return (
    <div className="lg:col-span-6 xl:col-span-6 space-y-4">
      {/* Hidden file input for 1-click file replacement */}
      <input
        type="file"
        ref={replaceInputRef}
        className="hidden"
        id="replace-file-input"
        accept={acceptedMimeTypes}
        onChange={onReplaceFile}
      />

      <div className="space-y-4">
        {/* 1. Stage Top Action Strip */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-brand-50 dark:bg-slate-800 border border-brand-100 dark:border-slate-700 flex items-center justify-center text-brand-600 dark:text-brand-400 flex-shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h4 className="text-slate-900 dark:text-white font-bold text-sm truncate max-w-xs sm:max-w-md" title={file.name}>
                {file.name}
              </h4>
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono">
                <span>{(file.size / 1024 / 1024).toFixed(2)} MB</span>
                {pdfPageCount && <span>• {pdfPageCount} {pdfPageCount === 1 ? 'Page' : 'Pages'}</span>}
                <span>•</span>
                <span className="text-brand-600 dark:text-brand-400 font-semibold uppercase">{file.name.split('.').pop()}</span>
              </div>
            </div>
          </div>

          {/* Fast Swap / Clear / Media Verification Buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            {isMediaTool && (
              <>
                <button
                  type="button"
                  onClick={() => setMediaModalOpen(true)}
                  aria-label={`Open ${file.name}`}
                  title={`Open & verify uploaded ${mediaKind}`}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    mediaKind === 'audio'
                      ? 'bg-violet-50 dark:bg-violet-950/50 hover:bg-violet-100 dark:hover:bg-violet-900/60 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800'
                      : 'bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5 shrink-0" />
                  <span>Open</span>
                </button>
                <button
                  type="button"
                  onClick={() => openMediaSourceInNewTab(file)}
                  aria-label={`Open ${file.name} in new tab`}
                  title="Open in New Tab"
                  className="p-1.5 rounded-xl text-slate-600 dark:text-slate-300 hover:text-brand-700 dark:hover:text-brand-300 bg-slate-100 dark:bg-slate-800 hover:bg-brand-50 dark:hover:bg-brand-950/50 border border-slate-200 dark:border-slate-700 hover:border-brand-200 dark:hover:border-brand-800 transition-colors cursor-pointer shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => replaceInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
              title="Replace with another file"
            >
              <RefreshCw className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              <span>Replace</span>
            </button>
            <button
              type="button"
              onClick={onClear}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-red-50 dark:bg-red-950/60 hover:bg-red-100 dark:hover:bg-red-900/60 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900 transition-colors cursor-pointer"
              title="Remove file"
            >
              <X className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          </div>
        </div>

        {/* 2. Interactive Preview Canvas */}
        {canvasContent ? (
          typeof canvasContent === 'function' ? (
            canvasContent(canvasContext)
          ) : (
            canvasContent
          )
        ) : (
          <div className="rounded-3xl bg-slate-950/95 border border-slate-800 p-4 sm:p-5 shadow-2xl overflow-hidden relative min-h-[420px] flex flex-col justify-center select-none">
            {/* Subtle Canvas Dot Grid */}
            <div
              className="absolute inset-0 opacity-15 pointer-events-none"
              style={{
                backgroundImage: 'radial-gradient(circle at 1px 1px, #60a5fa 1px, transparent 0)',
                backgroundSize: '20px 20px',
              }}
            />

            {/* PDF Visual Stage with Multi-Page Verification */}
            {activeFileType === 'pdf' && (
              <div className="w-full flex flex-col items-center justify-between relative z-10 gap-3">
                {/* Multi-page top controls bar */}
                {totalPages > 1 && (
                  <div className="w-full flex flex-wrap items-center justify-between gap-2 bg-slate-900/90 border border-slate-800 rounded-2xl px-3 py-2 text-xs text-slate-200 shadow-lg">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => goToPage(activePage - 1)}
                        disabled={activePage <= 1 || viewMode === 'grid'}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-slate-200 transition-colors cursor-pointer"
                        aria-label="Previous page"
                        title="Previous page"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>

                      <div className="flex items-center gap-1.5 px-1.5 font-mono text-xs">
                        <span className="text-slate-400">Page</span>
                        <input
                          type="number"
                          min={1}
                          max={totalPages}
                          value={pageInput}
                          onChange={(e) => setPageInput(e.target.value)}
                          onBlur={handlePageInputCommit}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handlePageInputCommit();
                            }
                          }}
                          aria-label="Go to page"
                          data-no-tool-submit="true"
                          className="w-12 text-center bg-slate-800 border border-slate-700 rounded-md px-1 py-0.5 text-white font-bold focus:outline-none focus:border-brand-500"
                        />
                        <span className="text-slate-400">of {totalPages}</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => goToPage(activePage + 1)}
                        disabled={activePage >= totalPages || viewMode === 'grid'}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-slate-200 transition-colors cursor-pointer"
                        aria-label="Next page"
                        title="Next page"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handleToggleGrid}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-white transition-colors cursor-pointer"
                    >
                      {viewMode === 'single' ? (
                        <>
                          <LayoutGrid className="w-3.5 h-3.5 text-brand-400" />
                          <span>All Pages ({totalPages})</span>
                        </>
                      ) : (
                        <>
                          <FileIcon className="w-3.5 h-3.5 text-brand-400" />
                          <span>Single Page View</span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                {isLoadingThumb ? (
                  <div className="flex flex-col items-center gap-2 text-slate-400 py-16">
                    <Loader2 className="w-8 h-8 animate-spin text-brand-400" />
                    <span className="text-xs font-mono">Rendering document pages...</span>
                  </div>
                ) : viewMode === 'grid' && totalPages > 1 ? (
                  <div className="w-full space-y-3">
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[420px] overflow-y-auto pr-1 py-1">
                      {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pgNum) => {
                        const thumbSrc = resolvedPages[pgNum];
                        const isSelected = pgNum === activePage;
                        return (
                          <button
                            key={pgNum}
                            type="button"
                            onClick={() => {
                              setViewMode('single');
                              goToPage(pgNum);
                            }}
                            className={`group relative rounded-xl p-1.5 border text-left transition-all cursor-pointer ${
                              isSelected
                                ? 'bg-slate-800 border-brand-500 ring-2 ring-brand-500/40'
                                : 'bg-slate-900/90 border-slate-800 hover:border-slate-600'
                            }`}
                          >
                            <div className="aspect-[3/4] w-full rounded-lg bg-white overflow-hidden flex items-center justify-center">
                              {thumbSrc ? (
                                <img
                                  src={thumbSrc}
                                  alt={`PDF Page ${pgNum} Preview`}
                                  className="w-full h-full object-contain"
                                />
                              ) : (
                                <div className="flex flex-col items-center gap-1 text-slate-400 p-2 text-center">
                                  <FileText className="w-5 h-5 text-slate-300" />
                                  <span className="text-[10px] font-mono text-slate-500">Click to load</span>
                                </div>
                              )}
                            </div>
                            <div className="mt-1 flex items-center justify-between px-1">
                              <span className="text-[10px] font-mono font-bold text-slate-200">
                                Page {pgNum}
                              </span>
                              {isSelected && (
                                <span className="text-[9px] font-bold uppercase text-brand-400">Active</span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {loadedPageCount < totalPages && onRequestPageRange && (
                      <div className="flex justify-center">
                        <button
                          type="button"
                          onClick={() => {
                            let nextMissing = 1;
                            for (let p = 1; p <= totalPages; p++) {
                              if (!resolvedPages[p]) {
                                nextMissing = p;
                                break;
                              }
                            }
                            onRequestPageRange(nextMissing, 15);
                          }}
                          disabled={isLoadingPage}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {isLoadingPage && <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-400" />}
                          <span>
                            {isLoadingPage
                              ? 'Loading remaining pages...'
                              : `Load More Pages (${loadedPageCount}/${totalPages} loaded)`}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                ) : activeImage ? (
                  <div className="w-full flex flex-col items-center gap-3">
                    <div className="relative group">
                      <div className="bg-white rounded-lg shadow-2xl border border-white/20 p-1.5 overflow-hidden max-w-[85vw] sm:max-w-md relative">
                        <img
                          src={activeImage}
                          alt={`PDF Page ${activePage} Preview`}
                          className="w-full max-h-[420px] object-contain rounded"
                        />
                        {isLoadingPage && (
                          <div className="absolute inset-0 bg-slate-950/50 flex items-center justify-center rounded">
                            <Loader2 className="w-6 h-6 animate-spin text-brand-400" />
                          </div>
                        )}
                      </div>
                      <div className="absolute top-3 right-3 bg-slate-900/90 text-white text-[10px] font-mono px-2 py-0.5 rounded-md border border-slate-700 shadow-md">
                        {totalPages > 1 ? `PAGE ${activePage} / ${totalPages}` : 'PAGE 1'}
                      </div>
                    </div>

                    {/* Quick Page Strip for multi-page verification */}
                    {totalPages > 1 && (
                      <div
                        className="w-full flex items-center gap-1.5 overflow-x-auto pb-1 pt-0.5 px-1"
                        aria-label="PDF page thumbnails"
                      >
                        {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pgNum) => {
                          const thumbSrc = resolvedPages[pgNum];
                          const isCurrent = pgNum === activePage;
                          return (
                            <button
                              key={pgNum}
                              type="button"
                              onClick={() => goToPage(pgNum)}
                              aria-label={`Select Page ${pgNum}`}
                              aria-current={isCurrent ? 'page' : undefined}
                              className={`shrink-0 flex flex-col items-center gap-1 rounded-xl p-1 border transition-all cursor-pointer ${
                                isCurrent
                                  ? 'bg-brand-600/25 border-brand-400 text-white ring-1 ring-brand-400'
                                  : 'bg-slate-900/80 border-slate-800 hover:border-slate-600 text-slate-300'
                              }`}
                            >
                              {thumbSrc ? (
                                <img
                                  src={thumbSrc}
                                  alt={`Page ${pgNum}`}
                                  className="w-9 h-12 object-cover rounded bg-white"
                                />
                              ) : (
                                <div className="w-9 h-12 rounded bg-slate-800/90 border border-slate-700 flex items-center justify-center text-[10px] font-mono text-slate-400">
                                  P{pgNum}
                                </div>
                              )}
                              <span className="text-[10px] font-mono font-bold leading-none pb-0.5">
                                {pgNum}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : isLoadingPage ? (
                  <div className="flex flex-col items-center gap-2 text-slate-400 py-16">
                    <Loader2 className="w-8 h-8 animate-spin text-brand-400" />
                    <span className="text-xs font-mono">Loading Page {activePage}...</span>
                  </div>
                ) : preview ? (
                  <iframe
                    src={`${preview}#page=${activePage}&toolbar=0&navpanes=0&scrollbar=1`}
                    title={`PDF Document Page ${activePage} Preview`}
                    className="w-full h-[440px] rounded-2xl border border-slate-800 bg-white shadow-2xl"
                  />
                ) : null}
              </div>
            )}

            {/* Image Visual Stage */}
            {activeFileType === 'image' && preview && (
              <div className="w-full flex items-center justify-center p-2 relative z-10">
                <img
                  src={preview}
                  alt="Loaded Image Preview"
                  className="max-h-[440px] max-w-full object-contain rounded-xl shadow-2xl border border-white/10"
                />
              </div>
            )}

            {/* Video Visual Stage */}
            {activeFileType === 'video' && preview && (
              <div className="w-full max-w-xl relative z-10">
                <video controls className="w-full max-h-[420px] rounded-xl shadow-2xl bg-black">
                  <source src={preview} />
                </video>
              </div>
            )}

            {/* Audio Visual Stage */}
            {activeFileType === 'audio' && preview && (
              <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl space-y-4 relative z-10 text-center">
                <div className="w-16 h-16 rounded-2xl bg-brand-500/20 text-brand-400 border border-brand-500/30 flex items-center justify-center mx-auto">
                  <Zap className="w-8 h-8" />
                </div>
                <div>
                  <h4 className="text-white font-bold text-sm truncate">{file.name}</h4>
                  <p className="text-xs text-slate-400 font-mono mt-0.5">{(file.size / 1024 / 1024).toFixed(2)} MB Audio</p>
                </div>
                <audio controls className="w-full" id="audio-preview">
                  <source src={preview} />
                </audio>
              </div>
            )}

            {/* Generic Document Visual Stage */}
            {(activeFileType === 'document' || activeFileType === 'none') && (
              <div className="text-center p-8 space-y-3 relative z-10">
                <div className="w-16 h-16 rounded-3xl bg-brand-500/10 border border-brand-500/30 text-brand-400 flex items-center justify-center mx-auto">
                  <FileCode className="w-8 h-8" />
                </div>
                <div>
                  <h4 className="text-white font-bold text-base truncate max-w-xs sm:max-w-sm mx-auto">{file.name}</h4>
                  <p className="text-xs text-slate-400 font-mono mt-1">
                    {(file.size / 1024 / 1024).toFixed(2)} MB • Ready for processing
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                  <CheckCircle className="w-3.5 h-3.5" />
                  <span>File Verified & Ready</span>
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Uploaded Video / Audio Verification Modal (Video & Audio tools only) */}
      {isMediaTool && (
        <MediaPreviewModal
          isOpen={resolvedMediaModalOpen}
          mediaType={mediaKind}
          title={file.name}
          previewUrl={preview}
          badgeText={mediaKind === 'audio' ? 'Uploaded Audio' : 'Uploaded Video'}
          sizeBytes={file.size}
          onOpenInNewTab={() => openMediaSourceInNewTab(file)}
          onClose={() => setMediaModalOpen(false)}
        />
      )}
    </div>
  );
};

export default ToolPreviewStage;
