// DocuFlow AI — Interactive PDF Organize & Page Reorder Studio
import React, { useState, useEffect } from 'react';
import { useDropzone } from 'react-dropzone';
import {
  Upload,
  RotateCw,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Loader2,
  Sparkles,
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
import { getDownloadUrlWithToken } from '@/utils/downloadHelper';
import { BackToToolsButton } from '@/components/BackToToolsButton';
import { organizeLocally, downloadLocalPDF } from '@/utils/clientPdfEngine';

interface PageItem {
  id: string;
  originalPage: number;
  rotation: number;
  imageData?: string;
  width?: number;
  height?: number;
}

export const PDFOrganizeStudioPage: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState<PageItem[]>([]);
  const [isLoadingPages, setIsLoadingPages] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [localInstantMode, setLocalInstantMode] = useState<boolean>(false);
  const [result, setResult] = useState<{
    download_url: string;
    filename: string;
    size?: number;
    pages?: number;
  } | null>(null);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: { 'application/pdf': ['.pdf'] },
    maxFiles: 1,
    onDrop: async (acceptedFiles) => {
      if (acceptedFiles.length > 0) {
        await handleLoadPDF(acceptedFiles[0]);
      }
    },
  });

  // Global Clipboard Paste Handler (Ctrl+V)
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].kind === 'file') {
          const f = items[i].getAsFile();
          if (f && (f.type === 'application/pdf' || /\.pdf$/i.test(f.name))) {
            handleLoadPDF(f);
            toast.success(`Loaded ${f.name} from clipboard!`);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, []);


  const handleLoadPDF = async (selectedFile: File) => {
    setFile(selectedFile);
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

  const deletePage = (index: number) => {
    if (pages.length <= 1) {
      toast.error('PDF must have at least one page');
      return;
    }
    setPages((prev) => prev.filter((_, i) => i !== index));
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

    // ⚡ Local Instant Mode: process entirely in-browser with pdf-lib (zero upload)
    if (localInstantMode) {
      try {
        const orderedIndices = pages.map((p) => p.originalPage - 1);
        const rotations: Record<number, number> = {};
        pages.forEach((p) => { if (p.rotation !== 0) rotations[p.originalPage - 1] = p.rotation; });
        const localResult = await organizeLocally(file, orderedIndices, rotations);
        downloadLocalPDF(localResult);
        toast.success(`⚡ Organized locally — ${localResult.pageCount} pages, no upload!`);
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

      const res = await api.post('/pdf/organize', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      setResult(res.data);
      toast.success('PDF successfully organized!');
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Failed to organize PDF');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="min-h-screen pt-20 pb-20 px-4 sm:px-6 relative z-10">
      <div className="max-w-6xl mx-auto">
        {/* Top Header */}
        <div className="flex items-center justify-between mb-6">
          <BackToToolsButton defaultCategory="pdf" />
          <div className="flex items-center gap-3">
            {/* Zero Upload Mode Toggle */}
            <button
              onClick={() => setLocalInstantMode((v) => !v)}
              title={localInstantMode ? 'Switch to Server Mode' : 'Enable Local Instant Mode (Zero Upload)'}
              className={`flex items-center gap-2 text-xs font-semibold px-3 py-1.5 rounded-full border transition-all ${
                localInstantMode
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-300 shadow-emerald-100 shadow-sm'
                  : 'bg-slate-50 text-slate-500 border-slate-200 hover:border-blue-300 hover:text-blue-600'
              }`}
            >
              {localInstantMode ? (
                <><ShieldCheck className="w-3.5 h-3.5" /><span>⚡ Zero Upload ON</span></>
              ) : (
                <><Zap className="w-3.5 h-3.5" /><span>Local Mode</span></>
              )}
            </button>
            <div className="flex items-center gap-2 text-xs font-semibold px-3 py-1.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
              <Sparkles className="w-3.5 h-3.5 text-blue-600" />
              <span>Interactive PDF Studio</span>
            </div>
          </div>
        </div>

        <div className="text-center mb-8">
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 mb-2 tracking-tight flex items-center justify-center gap-3">
            <span className="text-3xl">🗂️</span>
            <span>Organize <span className="bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 bg-clip-text text-transparent">PDF</span></span>
          </h1>
          <p className="text-slate-600 text-sm sm:text-base max-w-lg mx-auto font-medium">
            Sort, reorder, rotate, duplicate, or delete pages in your PDF document with live visual preview.
          </p>
        </div>

        {/* Upload State */}
        {!file && (
          <div className="max-w-3xl mx-auto space-y-8 text-center pt-2">
            <div
              {...getRootProps()}
              id="file-drop-zone"
              className={`relative rounded-2xl sm:rounded-3xl border-2 border-dashed p-6 sm:p-10 md:p-14 text-center cursor-pointer transition-all duration-300 min-h-[280px] sm:min-h-[360px] flex flex-col items-center justify-center overflow-hidden bg-white shadow-xl ${
                isDragActive
                  ? 'border-blue-500 bg-blue-50/40 shadow-blue-500/20 scale-[1.01]'
                  : 'border-slate-300 hover:border-blue-500 hover:bg-slate-50/50'
              }`}
            >
              <input {...getInputProps()} id="main-file-input" />

              {/* Geometric Grid Background */}
              <div
                className="absolute inset-0 opacity-20 pointer-events-none"
                style={{
                  backgroundImage: 'radial-gradient(circle at 1px 1px, #3b82f6 1px, transparent 0)',
                  backgroundSize: '24px 24px',
                }}
              />

              {/* Upload Icon */}
              <div className="relative mb-5">
                <div
                  className={`w-20 h-20 rounded-3xl mx-auto flex items-center justify-center transition-all duration-300 shadow-md ${
                    isDragActive
                      ? 'bg-blue-600 text-white scale-110 shadow-blue-500/30'
                      : 'bg-gradient-to-br from-blue-50 via-indigo-50 to-white text-blue-600 border border-blue-200'
                  }`}
                >
                  <Upload className="w-10 h-10" />
                </div>
                <div className="absolute -bottom-2 -right-2 bg-blue-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow">
                  CONVERTX
                </div>
              </div>

              <h2 className="text-xl sm:text-2xl font-black text-slate-900 mb-2 tracking-tight">
                {isDragActive ? 'Release to Load Document!' : 'Choose a PDF to Organize'}
              </h2>
              <p className="text-slate-500 text-sm font-medium max-w-md mb-6">
                Drag and drop your document here, or click to browse. View all pages visually, rotate, duplicate, or delete them.
              </p>

              {/* Primary Browse Button */}
              <button
                type="button"
                className="btn-primary py-3 px-8 text-sm font-bold rounded-2xl shadow-md shadow-blue-500/20 mb-6 cursor-pointer pointer-events-none"
              >
                <Upload className="w-4 h-4 mr-2" />
                <span>Select PDF File</span>
              </button>

              {/* Formats & Limit Footer */}
              <div className="flex flex-wrap items-center justify-center gap-1.5 max-w-lg">
                <span className="text-[11px] px-2.5 py-0.5 bg-slate-100 border border-slate-200 rounded-md font-mono text-slate-700 font-semibold uppercase shadow-2xs">
                  PDF
                </span>
                <span className="text-xs text-slate-400 font-mono ml-2">Max 50MB • Interactive Grid Preview</span>
              </div>

              <div className="mt-4 text-[11px] text-slate-400 font-medium">
                💡 Tip: You can also paste copied PDF files directly with <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600 font-mono font-bold">Ctrl+V</kbd>
              </div>
            </div>
          </div>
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
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <a
                href={getDownloadUrlWithToken(result.download_url, result.filename || 'organized.pdf')}
                download={result.filename || 'organized.pdf'}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs py-3 px-8 rounded-xl shadow-md shadow-blue-500/20 transition-all"
              >
                <Download className="w-4 h-4" />
                <span>Download Organized PDF</span>
              </a>
              <button
                onClick={() => {
                  setFile(null);
                  setPages([]);
                  setResult(null);
                }}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs py-3 px-6 rounded-xl border border-slate-200 transition-all"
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
                      onClick={() => deletePage(idx)}
                      className="text-slate-400 hover:text-rose-600 p-1 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                      title="Delete page"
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

            {/* Bottom Floating Action Bar */}
            <div className="sticky bottom-6 bg-white/95 backdrop-blur-xl border border-slate-200/90 rounded-2xl p-4 shadow-xl max-w-xl mx-auto flex items-center justify-between gap-4 z-30">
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
