// ConvertXAI — Interactive PDF Organize & Page Reorder Studio
import React, { useState, useEffect } from 'react';
import { useDropzone } from 'react-dropzone';
import {
  RotateCw,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Loader2,
  FileText,
  RotateCcw,
  CheckCircle2,
  ArrowRight,
  RefreshCw,
  Zap,
  ShieldCheck,
} from 'lucide-react';
import api from '@/api/client';
import toast from 'react-hot-toast';
import { downloadFile, getDownloadUrlWithToken } from '@/utils/downloadHelper';
import { BackToToolsButton } from '@/components/BackToToolsButton';
import { SubscriptionDownloadGate } from '@/components/SubscriptionDownloadGate';
import { useToolSubscriptionGate } from '@/hooks/useToolSubscriptionGate';
import { ToolDropZone } from './common/ToolDropZone';
import { GuestModeBanner } from './common/GuestModeBanner';
import { organizeLocally, downloadLocalPDF } from '@/utils/clientPdfEngine';
import { CustomOutputNameField, buildFinalFilename } from './common/CustomOutputNameField';
import { useToolKeyboardAndPaste } from '@/hooks/useToolKeyboardAndPaste';

interface PageItem {
  id: string;
  originalPage: number;
  rotation: number;
  imageData?: string;
  width?: number;
  height?: number;
}

export const PDFOrganizeStudioPage: React.FC = () => {
  const gate = useToolSubscriptionGate('pdf-organize', 'Organize PDF');
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState<PageItem[]>([]);
  const [isLoadingPages, setIsLoadingPages] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [localInstantMode, setLocalInstantMode] = useState<boolean>(false);
  const [customFilename, setCustomFilename] = useState<string>('');
  const [result, setResult] = useState<{
    download_url: string;
    filename: string;
    size?: number;
    pages?: number;
  } | null>(null);

  // Scroll to Result Card at top when conversion completes, preventing footer clamping
  useEffect(() => {
    if (result) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      if (document.documentElement) document.documentElement.scrollTop = 0;
      if (document.body) document.body.scrollTop = 0;

      const timer = setTimeout(() => {
        window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [result]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: { 'application/pdf': ['.pdf'] },
    maxFiles: 1,
    onDrop: async (acceptedFiles) => {
      if (acceptedFiles.length > 0) {
        await handleLoadPDF(acceptedFiles[0]);
      }
    },
  });

  // Global Ctrl+V PDF Paste & Enter to Save Organized PDF via shared hook
  useToolKeyboardAndPaste({
    acceptExtensions: ['pdf'],
    multiple: false,
    onPasteFiles: (pasted) => handleLoadPDF(pasted[0]),
    pasteToastLabel: 'Organize PDF',
    unsupportedPasteMessage: 'Only PDF files can be pasted into Organize PDF.',
    onSubmit: () => handleSaveOrganizedPDF(),
    canSubmit: Boolean(file && pages.length > 0 && !isProcessing && !result),
  });

  const handleLoadPDF = async (selectedFile: File) => {
    setFile(selectedFile);
    setCustomFilename(`${selectedFile.name.replace(/\.[^/.]+$/, '')}_organized.pdf`);
    setResult(null);
    setIsLoadingPages(true);

    try {
      const fd = new FormData();
      fd.append('file', selectedFile);
      fd.append('dpi', '120');
      fd.append('max_pages', '50');

      const res = await api.post('/pdf/render-preview', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      if (res.data && Array.isArray(res.data.pages) && res.data.pages.length > 0) {
        const loaded: PageItem[] = res.data.pages.map((p: any, idx: number) => ({
          id: `page-${idx}-${Date.now()}`,
          originalPage: p.page_number,
          rotation: 0,
          imageData: p.image_data,
          width: p.width,
          height: p.height,
        }));
        setPages(loaded);
        toast.success(`Loaded ${loaded.length} pages ready to organize`);
      } else {
        // Fallback if preview rendering fails
        const count = res.data?.page_count || 1;
        const fallback: PageItem[] = Array.from({ length: count }, (_, i) => ({
          id: `page-${i}-${Date.now()}`,
          originalPage: i + 1,
          rotation: 0,
        }));
        setPages(fallback);
      }
    } catch {
      toast.error('Could not render page previews, fallback mode enabled');
      // Create at least 1 page representation
      setPages([
        { id: `page-0-${Date.now()}`, originalPage: 1, rotation: 0 }
      ]);
    } finally {
      setIsLoadingPages(false);
    }
  };

  const movePage = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= pages.length) return;
    const updated = [...pages];
    const [moved] = updated.splice(fromIndex, 1);
    updated.splice(toIndex, 0, moved);
    setPages(updated);
  };

  const rotatePage = (index: number) => {
    setPages((prev) =>
      prev.map((p, i) => (i === index ? { ...p, rotation: (p.rotation + 90) % 360 } : p))
    );
  };

  const deletePage = (pageId: string) => {
    if (pages.length <= 1) {
      toast.error('PDF must have at least one page');
      return;
    }
    setPages((prev) => prev.filter((page) => page.id !== pageId));
    toast.success('Page removed from document');
  };

  const duplicatePage = (index: number) => {
    const pageToDup = pages[index];
    const newPage: PageItem = {
      ...pageToDup,
      id: `page-${Date.now()}-${Math.random()}`,
    };
    const updated = [...pages];
    updated.splice(index + 1, 0, newPage);
    setPages(updated);
    toast.success('Page duplicated');
  };

  const rotateAll = () => {
    setPages((prev) => prev.map((p) => ({ ...p, rotation: (p.rotation + 90) % 360 })));
  };

  const reverseAll = () => {
    setPages((prev) => [...prev].reverse());
    toast.success('Pages reversed');
  };

  const handleSaveOrganizedPDF = async () => {
    if (!file || pages.length === 0) return;
    setIsProcessing(true);
    const finalDocName = buildFinalFilename(customFilename, `${file.name.replace(/\.[^/.]+$/, '')}_organized.pdf`, 'pdf');

    // ⚡ Local Instant Mode: process entirely in-browser with pdf-lib (zero upload)
    if (localInstantMode) {
      try {
        const orderedIndices = pages.map((p) => p.originalPage - 1);
        const rotations: Record<number, number> = {};
        pages.forEach((p) => { if (p.rotation !== 0) rotations[p.originalPage - 1] = p.rotation; });
        const localResult = await organizeLocally(file, orderedIndices, rotations);
        const namedLocal = { ...localResult, filename: finalDocName };
        const blob = new Blob([namedLocal.bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
        const blobUrl = URL.createObjectURL(blob);
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
        setResult({
          download_url: blobUrl,
          filename: finalDocName,
          size: namedLocal.sizeBytes,
          pages: namedLocal.pageCount,
        });
        if (!gate.isSubscriptionLocked) {
          downloadLocalPDF(namedLocal);
          toast.success(`⚡ Organized locally — ${localResult.pageCount} pages, no upload!`);
        } else {
          toast.success(`Organized ${localResult.pageCount} pages! Upgrade below to download your file.`);
        }
      } catch (err: any) {
        toast.error('Local processing failed: ' + (err?.message || 'Unknown error'));
      } finally {
        setIsProcessing(false);
      }
      return;
    }

    // ☁️ Server Mode: upload and process on the backend
    try {
      const pageSpecs = pages.map((p) => ({
        page: p.originalPage,
        rotation: p.rotation,
      }));

      const fd = new FormData();
      fd.append('file', file);
      fd.append('pages', JSON.stringify(pageSpecs));
      fd.append('custom_filename', finalDocName);

      const res = await api.post('/pdf/organize', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      setResult(res.data);
      toast.success('PDF successfully organized!');
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Failed to organize PDF');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="pt-[66px] sm:pt-[72px] pb-4 sm:pb-6 px-3 sm:px-6 relative z-10 text-slate-900 dark:text-slate-100">
      <div className="max-w-6xl mx-auto space-y-3">
        {/* Top Header */}
        <div className="flex items-center justify-between gap-2 sm:gap-3 pb-2.5 border-b border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <BackToToolsButton defaultCategory="pdf" />
            <div className="h-4 w-px bg-slate-200 dark:bg-slate-800 hidden md:block shrink-0" />
            <div className="hidden md:flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
              <span className="font-bold text-slate-800 dark:text-slate-200">Organize PDF</span>
              <span className="text-slate-300 dark:text-slate-600">•</span>
              <span className="text-slate-400 dark:text-slate-500">Interactive Studio</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Zero Upload Mode Toggle */}
            <button
              type="button"
              onClick={() => setLocalInstantMode((v) => !v)}
              title={localInstantMode ? 'Switch to Server Mode' : 'Enable Local Instant Mode (Zero Upload)'}
              className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 sm:px-3 py-1.5 rounded-full border transition-all cursor-pointer whitespace-nowrap shrink-0 select-none shadow-2xs ${
                localInstantMode
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100/60'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-blue-300 hover:text-blue-600 hover:bg-white'
              }`}
            >
              {localInstantMode ? (
                <>
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span className="hidden md:inline whitespace-nowrap">Zero Upload</span>
                  <span className="md:hidden whitespace-nowrap">Local</span>
                </>
              ) : (
                <>
                  <Zap className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span className="hidden md:inline whitespace-nowrap">Local Mode</span>
                  <span className="md:hidden whitespace-nowrap">Local</span>
                </>
              )}
            </button>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 sm:px-3 py-1.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 shadow-2xs whitespace-nowrap shrink-0 select-none">
              <FileText className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span className="hidden md:inline whitespace-nowrap">Interactive PDF Studio</span>
              <span className="md:hidden whitespace-nowrap">PDF Studio</span>
            </div>
          </div>
        </div>

        <GuestModeBanner className="mb-3.5 sm:mb-4" />

        {file && (
          <div className="text-center mb-4">
            <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 mb-2 tracking-tight flex items-center justify-center gap-3">
              <span className="text-3xl">🗂️</span>
              <span>Organize <span className="text-brand-600">PDF</span></span>
            </h1>
            <p className="text-slate-600 text-sm sm:text-base max-w-lg mx-auto font-medium">
              Sort, reorder, rotate, duplicate, or delete pages in your PDF document with live visual preview.
            </p>
          </div>
        )}

        {/* Upload State */}
        {!file && (
          <ToolDropZone
            title="Organize PDF Studio"
            description="Sort, reorder, rotate, duplicate, or delete pages in your PDF document with live visual preview."
            icon="🗂️"
            heading="Choose a PDF to Organize"
            dragActiveHeading="Release to Load Document!"
            subtitle="Drag and drop your document here, or click to browse. View all pages visually, rotate, duplicate, or delete them."
            buttonText="Select PDF File"
            acceptedFormats={['PDF']}
            limitText="Max 50MB • Interactive Grid Preview"
            getRootProps={getRootProps}
            getInputProps={getInputProps}
            isDragActive={isDragActive}
          />
        )}

        {/* Loading Spinner */}
        {isLoadingPages && (
          <div className="max-w-md mx-auto bg-white border border-slate-200 rounded-2xl p-12 text-center shadow-sm">
            <Loader2 className="w-10 h-10 text-blue-600 animate-spin mx-auto mb-4" />
            <h3 className="font-bold text-slate-900 text-base mb-1">Loading Document Pages...</h3>
            <p className="text-xs text-slate-500">Rendering visual thumbnails for interactive sorting.</p>
          </div>
        )}

        {/* Result Ready View */}
        {result && (
          <div className="max-w-xl mx-auto bg-white border border-emerald-200 rounded-3xl p-8 text-center shadow-sm mb-8">
            <div className="w-16 h-16 bg-emerald-50 text-emerald-600 border border-emerald-200 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h3 className="text-2xl font-extrabold text-slate-900 mb-2">PDF Successfully Organized!</h3>
            <p className="text-slate-600 text-xs sm:text-sm mb-6">
              Your new document with {pages.length} organized pages is ready for download.
            </p>
            <div className={`flex flex-col ${gate.isSubscriptionLocked ? 'items-stretch max-w-md mx-auto' : 'sm:flex-row items-center justify-center'} gap-3`}>
              {(() => {
                const dlName = buildFinalFilename(customFilename, result.filename || 'organized.pdf', 'pdf');
                return (
                  <SubscriptionDownloadGate gate={gate} actionLabel="downloading the organized PDF">
                    <a
                      href={result.download_url.startsWith('blob:') ? result.download_url : getDownloadUrlWithToken(result.download_url, dlName)}
                      download={dlName}
                      onClick={(e) => {
                        if (result.download_url.startsWith('blob:')) return;
                        e.preventDefault();
                        downloadFile(result.download_url, dlName);
                      }}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs py-3 px-8 rounded-xl shadow-md shadow-blue-500/20 transition-all"
                    >
                      <Download className="w-4 h-4" />
                      <span>Download Organized PDF</span>
                    </a>
                  </SubscriptionDownloadGate>
                );
              })()}
              <button
                onClick={() => {
                  setFile(null);
                  setPages([]);
                  setResult(null);
                }}
                className={`w-full ${gate.isSubscriptionLocked ? '' : 'sm:w-auto'} inline-flex items-center justify-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs py-3 px-6 rounded-xl border border-slate-200 transition-all`}
              >
                <RefreshCw className="w-4 h-4" />
                <span>Organize Another PDF</span>
              </button>
            </div>
          </div>
        )}

        {/* Pages Organizer Grid */}
        {file && !isLoadingPages && !result && (
          <div className="space-y-6">
            {/* Custom Output Name */}
            <div className="max-w-2xl mx-auto">
              <CustomOutputNameField
                value={customFilename}
                onChange={setCustomFilename}
                extension="pdf"
                defaultName={file ? `${file.name.replace(/\.[^/.]+$/, '')}_organized.pdf` : 'organized.pdf'}
                placeholder="organized_document.pdf"
                onResetDefault={() =>
                  setCustomFilename(file ? `${file.name.replace(/\.[^/.]+$/, '')}_organized.pdf` : 'organized.pdf')
                }
              />
            </div>

            {/* Control Bar */}
            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm truncate max-w-xs">{file.name}</h3>
                  <p className="text-[11px] text-slate-500">{pages.length} pages • Drag or use arrows to reorder</p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={rotateAll}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-xl border border-slate-200 transition-all cursor-pointer"
                  title="Rotate all pages clockwise by 90 degrees"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Rotate All</span>
                </button>
                <button
                  type="button"
                  onClick={reverseAll}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-xl border border-slate-200 transition-all cursor-pointer"
                  title="Reverse page sequence"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reverse Order</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (file) handleLoadPDF(file);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-xl border border-slate-200 transition-all cursor-pointer"
                  title="Reset to original order"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFile(null);
                    setPages([]);
                  }}
                  className="text-xs text-rose-600 hover:text-rose-700 font-semibold px-2 py-1.5 transition-colors cursor-pointer"
                >
                  Change File
                </button>
              </div>
            </div>

            {/* Grid of Page Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {pages.map((p, idx) => (
                <div
                  key={p.id}
                  className="group bg-white border border-slate-200/90 hover:border-blue-400 rounded-2xl p-3 shadow-xs hover:shadow-md transition-all flex flex-col justify-between relative"
                >
                  {/* Top Badge & Delete */}
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                      Page {idx + 1}
                      {p.originalPage !== idx + 1 && (
                        <span className="text-slate-400 font-normal ml-1">({p.originalPage})</span>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        deletePage(p.id);
                      }}
                      className="text-slate-400 hover:text-rose-600 p-1 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                      title="Delete page"
                      aria-label={`Delete page ${idx + 1}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Thumbnail Preview */}
                  <div className="aspect-[3/4] bg-slate-50 border border-slate-100 rounded-xl overflow-hidden flex items-center justify-center relative my-1 select-none">
                    {p.imageData ? (
                      <img
                        src={p.imageData}
                        alt={`Page ${idx + 1}`}
                        className="w-full h-full object-contain transition-transform duration-200"
                        style={{ transform: `rotate(${p.rotation}deg)` }}
                      />
                    ) : (
                      <div
                        className="text-center p-3 transition-transform duration-200"
                        style={{ transform: `rotate(${p.rotation}deg)` }}
                      >
                        <FileText className="w-8 h-8 text-slate-400 mx-auto mb-1" />
                        <span className="text-xs font-bold text-slate-700">Page {p.originalPage}</span>
                      </div>
                    )}

                    {p.rotation > 0 && (
                      <span className="absolute bottom-1 right-1 bg-slate-900/80 text-white text-[9px] font-bold px-1.5 py-0.5 rounded">
                        {p.rotation}°
                      </span>
                    )}
                  </div>

                  {/* Card Actions Toolbar */}
                  <div className="flex items-center justify-between pt-2 mt-1 border-t border-slate-100 text-slate-600">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => movePage(idx, idx - 1)}
                      className="p-1.5 rounded-lg hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer transition-colors"
                      title="Move Left"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => rotatePage(idx)}
                      className="p-1.5 rounded-lg hover:bg-blue-50 hover:text-blue-600 cursor-pointer transition-colors"
                      title="Rotate 90° Clockwise"
                    >
                      <RotateCw className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => duplicatePage(idx)}
                      className="p-1.5 rounded-lg hover:bg-purple-50 hover:text-purple-600 cursor-pointer transition-colors"
                      title="Duplicate Page"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      disabled={idx === pages.length - 1}
                      onClick={() => movePage(idx, idx + 1)}
                      className="p-1.5 rounded-lg hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer transition-colors"
                      title="Move Right"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Bottom Action Bar */}
            <div
              data-testid="organize-action-bar"
              className="bg-white border border-slate-200/90 rounded-2xl p-3.5 sm:p-4 shadow-sm max-w-xl mx-auto flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3"
            >
              <div className="text-xs text-slate-600">
                <span className="font-bold text-slate-900">{pages.length} Pages</span> organized in sequence
              </div>

              <button
                type="button"
                disabled={isProcessing}
                onClick={handleSaveOrganizedPDF}
                className="bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs py-2.5 px-6 rounded-xl shadow-md shadow-blue-500/20 hover:shadow-lg transition-all cursor-pointer inline-flex items-center gap-2 disabled:opacity-50"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Saving Organized PDF...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>Save & Download PDF</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default PDFOrganizeStudioPage;
