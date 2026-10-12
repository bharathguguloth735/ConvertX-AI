import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useDropzone } from 'react-dropzone';
import {
  Scissors, FileText, CheckCircle2, AlertCircle, Download,
  Loader2, Sparkles, Zap, ShieldCheck, Check, Grid,
  CheckSquare, Layers, Info, SlidersHorizontal, Upload,
  Lock, ExternalLink, Eye, X, ChevronLeft, ChevronRight
} from 'lucide-react';
import api from '@/api/client';
import toast from 'react-hot-toast';
import { BackToToolsButton } from '@/components/BackToToolsButton';
import { downloadFile } from '@/utils/downloadHelper';
import {
  splitPDFLocally,
  splitPDFByRangesLocally,
  extractPagesLocally,
  splitEvenOddLocally,
  inspectPDFLocally,
  downloadLocalPDF,
  LocalPDFResult,
} from '@/utils/clientPdfEngine';

export type SplitMode = 'chunk' | 'range' | 'extract' | 'even_odd';

interface PagePreview {
  page_number: number;
  image_data?: string;
  width?: number;
  height?: number;
}

interface SplitPartOutput {
  part: number;
  filename: string;
  download_url?: string;
  localResult?: LocalPDFResult;
  pageRangeStr?: string;
  sizeBytes?: number;
}

export const PDFSplitStudio: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [splitMode, setSplitMode] = useState<SplitMode>('chunk');
  const [pagesPerSplit, setPagesPerSplit] = useState<number>(1);
  const [customRangesStr, setCustomRangesStr] = useState<string>('1-2, 3-4');
  const [selectedPages, setSelectedPages] = useState<Set<number>>(new Set());
  const [mergeExtracted, setMergeExtracted] = useState<boolean>(true);
  const [useLocalEngine, setUseLocalEngine] = useState<boolean>(true);

  // Document metadata & visual pages
  const [totalPages, setTotalPages] = useState<number>(1);
  const [pagePreviews, setPagePreviews] = useState<PagePreview[]>([]);
  const [isLoadingPreviews, setIsLoadingPreviews] = useState<boolean>(false);
  const [stageView, setStageView] = useState<'grid' | 'document'>('grid');
  const [docBlobUrl, setDocBlobUrl] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Set<number>>(new Set());
  const [inspectModalPage, setInspectModalPage] = useState<number | null>(null);

  useEffect(() => {
    if (!file) {
      if (docBlobUrl) URL.revokeObjectURL(docBlobUrl);
      setDocBlobUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setDocBlobUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  const resolveImageSrc = (raw?: string): string => {
    if (!raw) return '';
    if (raw.startsWith('data:')) return raw;
    return `data:image/png;base64,${raw}`;
  };

  // Execution state
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [processProgress, setProcessProgress] = useState<number>(0);
  const [results, setResults] = useState<SplitPartOutput[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // File loading handler
  const handleLoadPDF = useCallback(async (selectedFile: File) => {
    setFile(selectedFile);
    setResults(null);
    setError(null);
    setFailedImages(new Set());
    setInspectModalPage(null);
    setIsLoadingPreviews(true);
    setProcessProgress(0);

    let docPages = 1;
    try {
      const meta = await inspectPDFLocally(selectedFile);
      if (meta && meta.pageCount > 0) {
        docPages = meta.pageCount;
        setTotalPages(meta.pageCount);
      }
    } catch {
      // Local inspect fallback
    }

    setPagesPerSplit(1);
    if (docPages >= 4) {
      setCustomRangesStr(`1-2, 3-${docPages}`);
    } else if (docPages >= 2) {
      setCustomRangesStr(`1-1, 2-${docPages}`);
    } else {
      setCustomRangesStr(`1-1`);
    }
    setSelectedPages(new Set(Array.from({ length: docPages }, (_, i) => i + 1)));

    // Fetch rich visual preview thumbnails
    try {
      const fd = new FormData();
      fd.append('file', selectedFile);
      fd.append('dpi', '110');
      fd.append('max_pages', '40');

      const res = await api.post('/pdf/render-preview', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      if (res.data && Array.isArray(res.data.pages) && res.data.pages.length > 0) {
        setPagePreviews(res.data.pages);
        if (res.data.page_count && res.data.page_count > docPages) {
          setTotalPages(res.data.page_count);
        }
      } else {
        const fallback: PagePreview[] = Array.from({ length: docPages }, (_, i) => ({
          page_number: i + 1,
        }));
        setPagePreviews(fallback);
      }
    } catch {
      const fallback: PagePreview[] = Array.from({ length: docPages }, (_, i) => ({
        page_number: i + 1,
      }));
      setPagePreviews(fallback);
    } finally {
      setIsLoadingPreviews(false);
    }
  }, []);

  // Dropzone setup with robust error fallback & rejection handler
  const onDrop = useCallback(
    async (accepted: File[], rejections: any[]) => {
      if (accepted.length > 0) {
        await handleLoadPDF(accepted[0]);
        return;
      }
      if (rejections.length > 0) {
        const rejected = rejections[0].file;
        if (rejected && (rejected.type === 'application/pdf' || /\.pdf$/i.test(rejected.name))) {
          await handleLoadPDF(rejected);
          return;
        }
        toast.error('Please select a valid PDF file.');
      }
    },
    [handleLoadPDF]
  );

  const { getRootProps, getInputProps, isDragActive, open: openBrowse } = useDropzone({
    accept: {
      'application/pdf': ['.pdf'],
      'application/x-pdf': ['.pdf'],
    },
    maxFiles: 1,
    noClick: false,
    multiple: false,
    onDrop,
  });

  // Global Clipboard (Ctrl+V) listener
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].kind === 'file') {
          const f = items[i].getAsFile();
          if (f && (f.type === 'application/pdf' || /\.pdf$/i.test(f.name))) {
            handleLoadPDF(f);
            toast.success(`Loaded "${f.name}" from clipboard!`);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [handleLoadPDF]);

  // Close inspect modal on Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && inspectModalPage !== null) {
        setInspectModalPage(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [inspectModalPage]);

  // Parse custom ranges
  const parsedRanges = useMemo(() => {
    if (splitMode !== 'range') return [];
    const segments = customRangesStr.split(',').map((s) => s.trim()).filter(Boolean);
    const valid: Array<{ start: number; end: number; label: string }> = [];

    for (const seg of segments) {
      if (seg.includes('-')) {
        const [sStr, eStr] = seg.split('-').map((x) => parseInt(x.trim(), 10));
        if (!isNaN(sStr) && !isNaN(eStr) && sStr >= 1 && eStr >= sStr) {
          const clampedEnd = Math.min(eStr, totalPages);
          const clampedStart = Math.min(sStr, clampedEnd);
          valid.push({
            start: clampedStart,
            end: clampedEnd,
            label: `Pages ${clampedStart}–${clampedEnd}`,
          });
        }
      } else {
        const val = parseInt(seg, 10);
        if (!isNaN(val) && val >= 1 && val <= totalPages) {
          valid.push({
            start: val,
            end: val,
            label: `Page ${val}`,
          });
        }
      }
    }
    return valid;
  }, [customRangesStr, splitMode, totalPages]);

  // Compute live output part count and file descriptions
  const outputForecast = useMemo(() => {
    const base = file ? file.name.replace(/\.pdf$/i, '') : 'document';
    const total = file ? totalPages : 1;

    if (splitMode === 'chunk') {
      const chunk = Math.max(1, pagesPerSplit);
      const count = Math.ceil(total / chunk);
      const items = Array.from({ length: count }, (_, i) => {
        const s = i * chunk + 1;
        const e = Math.min((i + 1) * chunk, total);
        return {
          filename: `${base}_part${i + 1}.pdf`,
          range: s === e ? `Page ${s}` : `Pages ${s}–${e}`,
        };
      });
      return { count, items };
    }

    if (splitMode === 'range') {
      const items = parsedRanges.map((r) => ({
        filename: `${base}_range_${r.start}-${r.end}.pdf`,
        range: r.label,
      }));
      return { count: items.length, items };
    }

    if (splitMode === 'extract') {
      const selected = Array.from(selectedPages).sort((a, b) => a - b);
      if (selected.length === 0) return { count: 0, items: [] };

      if (mergeExtracted) {
        return {
          count: 1,
          items: [
            {
              filename: `${base}_extracted.pdf`,
              range: `${selected.length} pages (${selected.join(', ')})`,
            },
          ],
        };
      } else {
        const items = selected.map((p) => ({
          filename: `${base}_page_${p}.pdf`,
          range: `Page ${p}`,
        }));
        return { count: items.length, items };
      }
    }

    if (splitMode === 'even_odd') {
      const hasOdd = total >= 1;
      const hasEven = total >= 2;
      const items = [];
      if (hasOdd) items.push({ filename: `${base}_odd_pages.pdf`, range: 'Odd Pages (1, 3, 5...)' });
      if (hasEven) items.push({ filename: `${base}_even_pages.pdf`, range: 'Even Pages (2, 4, 6...)' });
      return { count: items.length, items };
    }

    return { count: 0, items: [] };
  }, [file, splitMode, pagesPerSplit, totalPages, parsedRanges, selectedPages, mergeExtracted]);

  // Toggle page selection in Extract mode
  const togglePageSelection = (pageNum: number) => {
    setSelectedPages((prev) => {
      const next = new Set(prev);
      if (next.has(pageNum)) {
        next.delete(pageNum);
      } else {
        next.add(pageNum);
      }
      return next;
    });
  };

  // Perform split processing
  const handleExecuteSplit = async () => {
    if (!file) {
      openBrowse();
      return;
    }

    if (splitMode === 'range' && parsedRanges.length === 0) {
      toast.error('Please specify at least one valid page range (e.g., 1-2, 3-4).');
      return;
    }

    if (splitMode === 'extract' && selectedPages.size === 0) {
      toast.error('Please select at least one page to extract.');
      return;
    }

    setIsProcessing(true);
    setError(null);
    setProcessProgress(20);

    try {
      if (useLocalEngine) {
        setProcessProgress(45);
        let localOutputs: LocalPDFResult[] = [];

        if (splitMode === 'chunk') {
          localOutputs = await splitPDFLocally(file, Math.max(1, pagesPerSplit));
        } else if (splitMode === 'range') {
          localOutputs = await splitPDFByRangesLocally(file, parsedRanges);
        } else if (splitMode === 'extract') {
          const sorted = Array.from(selectedPages).sort((a, b) => a - b);
          localOutputs = await extractPagesLocally(file, sorted, mergeExtracted);
        } else if (splitMode === 'even_odd') {
          localOutputs = await splitEvenOddLocally(file);
        }

        setProcessProgress(100);

        const formattedResults: SplitPartOutput[] = localOutputs.map((res, idx) => ({
          part: idx + 1,
          filename: res.filename,
          localResult: res,
          pageRangeStr: `${res.pageCount} ${res.pageCount === 1 ? 'Page' : 'Pages'}`,
          sizeBytes: res.sizeBytes,
        }));

        setResults(formattedResults);
        toast.success(`Successfully split into ${formattedResults.length} PDF documents!`);
        return;
      }

      // Cloud Server Processing
      setProcessProgress(40);
      const fd = new FormData();
      fd.append('file', file);
      fd.append('split_mode', splitMode);

      if (splitMode === 'chunk') {
        fd.append('pages_per_split', String(Math.max(1, pagesPerSplit)));
      } else if (splitMode === 'range') {
        fd.append('ranges', customRangesStr);
      } else if (splitMode === 'even_odd') {
        fd.append('split_mode', 'even_odd');
      } else if (splitMode === 'extract') {
        const extractFd = new FormData();
        extractFd.append('file', file);
        const sorted = Array.from(selectedPages).sort((a, b) => a - b);
        extractFd.append('pages', sorted.join(','));

        const extRes = await api.post('/pdf/extract-pages', extractFd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });

        setProcessProgress(100);
        if (extRes.data && extRes.data.download_url) {
          setResults([
            {
              part: 1,
              filename: extRes.data.filename || `${file.name.replace(/\.pdf$/i, '')}_extracted.pdf`,
              download_url: extRes.data.download_url,
              pageRangeStr: `${sorted.length} Pages`,
            },
          ]);
          toast.success('Successfully extracted pages!');
          return;
        }
      }

      const res = await api.post('/pdf/split', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      setProcessProgress(100);

      if (res.data && Array.isArray(res.data.parts) && res.data.parts.length > 0) {
        const formatted: SplitPartOutput[] = res.data.parts.map((p: any) => ({
          part: p.part,
          filename: p.filename,
          download_url: p.download_url,
          pageRangeStr: `Part ${p.part}`,
        }));
        setResults(formatted);
        toast.success(`Successfully created ${formatted.length} PDF parts!`);
      } else {
        throw new Error('Split operation completed without output parts.');
      }
    } catch (err: any) {
      console.error('PDF Split failed:', err);
      const msg = err?.response?.data?.message || err?.response?.data?.detail || err?.message || 'Split operation failed.';
      setError(msg);
      toast.error(msg);
    } finally {
      setIsProcessing(false);
    }
  };

  // Download all parts sequentially
  const handleDownloadAll = async () => {
    if (!results || results.length === 0) return;

    for (let i = 0; i < results.length; i++) {
      const part = results[i];
      if (part.localResult) {
        downloadLocalPDF(part.localResult);
      } else if (part.download_url) {
        downloadFile(part.download_url, part.filename);
      }
      if (i < results.length - 1) {
        await new Promise((r) => setTimeout(r, 260));
      }
    }
    toast.success(`Downloaded all ${results.length} files!`);
  };

  // Keyboard shortcut listener (Enter to process)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && file && !isProcessing && !results) {
        e.preventDefault();
        handleExecuteSplit();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [file, isProcessing, results, handleExecuteSplit]);

  return (
    <div className="min-h-screen bg-slate-50/60 pt-20 sm:pt-24 pb-20 px-3 sm:px-6 lg:px-8 relative z-10 text-slate-900">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Navigation & Header Command Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-slate-200/80">
          <div className="flex items-center gap-3">
            <BackToToolsButton />
            <div className="h-5 w-px bg-slate-200 hidden sm:block" />
            <div className="flex items-center gap-2 text-xs font-mono text-slate-500">
              <span className="font-semibold text-slate-700">PDF Splitter</span>
              <span>•</span>
              <span className="text-slate-400">Workbench Studio</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Keyboard shortcut hint */}
            <div className="hidden md:flex items-center gap-1.5 text-[11px] font-mono text-slate-500 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-lg">
              <span>Shortcuts:</span>
              <kbd className="bg-white px-1.5 py-0.5 rounded border border-slate-300 shadow-2xs font-semibold text-slate-700">Enter ↵</kbd>
              <span>Run</span>
              <kbd className="bg-white px-1.5 py-0.5 rounded border border-slate-300 shadow-2xs font-semibold text-slate-700">Ctrl+V</kbd>
              <span>Paste</span>
            </div>

            {/* In-Browser Engine Toggle */}
            <button
              type="button"
              onClick={() => setUseLocalEngine(!useLocalEngine)}
              title={useLocalEngine ? 'In-Browser Processing Active (Fastest & 100% Private)' : 'Switch to Cloud Processing'}
              className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full border shadow-2xs transition cursor-pointer ${
                useLocalEngine
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                  : 'bg-blue-50 text-blue-700 border-blue-200'
              }`}
            >
              {useLocalEngine ? (
                <>
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>⚡ Instant In-Browser</span>
                </>
              ) : (
                <>
                  <Zap className="w-3.5 h-3.5 text-blue-600" />
                  <span>Cloud Server</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* ══════════════════════════════════════════════════════════════════════
            HORIZONTAL 2-COLUMN WORKBENCH (EXACTLY MATCHING USER SCREENSHOT)
            Left: Canvas Stage (Dotted DropZone or Visual Pages Grid)
            Right: Parameters & Options Studio Console Card
        ══════════════════════════════════════════════════════════════════════ */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* ── LEFT COLUMN (7 COLS ON DESKTOP): CANVAS & PREVIEW STAGE ── */}
          <div className="lg:col-span-7 xl:col-span-7 space-y-4">
            {!file ? (
              /* State A: Dotted Dropzone Canvas (Identical to User Screenshot) */
              <div
                {...getRootProps()}
                className={`relative rounded-3xl border-2 border-dashed p-8 sm:p-14 text-center transition-all cursor-pointer bg-white/90 backdrop-blur-xs min-h-[480px] sm:min-h-[520px] flex flex-col items-center justify-center ${
                  isDragActive
                    ? 'border-blue-500 bg-blue-50/60 shadow-xl scale-[1.006]'
                    : 'border-slate-300 hover:border-blue-400 hover:shadow-lg'
                }`}
              >
                <input {...getInputProps()} />
                <div className="w-16 h-16 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mb-5 shadow-xs border border-blue-100/90">
                  <Upload className="w-8 h-8 stroke-[2.2]" />
                </div>
                <h2 className="text-xl sm:text-2xl font-black text-slate-900 mb-2 tracking-tight">
                  {isDragActive ? 'Release to Load Document!' : 'Drag & Drop File Here'}
                </h2>
                <p className="text-slate-500 text-xs sm:text-sm font-normal max-w-sm mx-auto mb-6 leading-relaxed">
                  or click anywhere on this canvas to browse files from your computer or device
                </p>

                {/* Primary Browse Button */}
                <div className="mb-6">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openBrowse();
                    }}
                    className="inline-flex items-center justify-center gap-2.5 py-3.5 px-8 text-sm sm:text-base font-bold rounded-xl bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-500/25 transition-all duration-200 cursor-pointer active:scale-95"
                  >
                    <Upload className="w-4 h-4 sm:w-5 sm:h-5" />
                    <span>Browse From Computer</span>
                  </button>
                </div>

                {/* Formats & Limit Badge */}
                <div className="flex items-center justify-center gap-2 text-xs text-slate-400">
                  <span className="font-mono bg-slate-100 border border-slate-200 px-2.5 py-0.5 rounded-md font-bold text-slate-700 uppercase">
                    PDF
                  </span>
                  <span>Max 50MB</span>
                </div>

                <div className="mt-4 text-xs text-slate-400 font-medium">
                  💡 Tip: You can also paste copied files directly with{' '}
                  <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600 font-mono font-bold text-[11px]">
                    Ctrl+V
                  </kbd>
                </div>
              </div>
            ) : (
              /* State B: Document Loaded Stage (File Card + Visual Page Stage with Cutlines) */
              <div className="space-y-4">
                {/* Document Information Card */}
                <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/90 shadow-xs flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center flex-shrink-0">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-900 truncate" title={file.name}>
                        {file.name}
                      </h3>
                      <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                        <span className="font-mono font-semibold">{(file.size / 1024 / 1024).toFixed(2)} MB</span>
                        <span>•</span>
                        <span className="px-2 py-0.2 rounded-full bg-blue-50 text-blue-700 font-bold border border-blue-200/60">
                          {totalPages} {totalPages === 1 ? 'Page' : 'Pages'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => setStageView(stageView === 'grid' ? 'document' : 'grid')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-blue-50 hover:bg-blue-100 text-blue-700 transition border border-blue-200 cursor-pointer"
                      title={stageView === 'grid' ? 'Read full document' : 'Switch to page grid'}
                    >
                      {stageView === 'grid' ? <FileText className="w-3.5 h-3.5" /> : <Grid className="w-3.5 h-3.5" />}
                      <span>{stageView === 'grid' ? 'Read Document' : 'Page Grid'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFile(null);
                        setResults(null);
                      }}
                      className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition border border-slate-200 cursor-pointer"
                    >
                      Replace File
                    </button>
                  </div>
                </div>

                {/* Interactive Visual Page Stage */}
                <div className="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-sm space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2">
                      <Grid className="w-4 h-4 text-blue-600" />
                      <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                        {stageView === 'grid' ? 'Document Pages & Visual Split Cutlines' : 'Uploaded PDF Document Reader'}
                      </h4>
                      {isLoadingPreviews && (
                        <span className="flex items-center gap-1 text-[11px] text-slate-400 ml-2">
                          <Loader2 className="w-3 h-3 animate-spin text-blue-500" /> Rendering thumbnails...
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 self-start sm:self-auto">
                      {/* View Switcher: Page Grid vs Full Document */}
                      <div className="flex items-center p-0.5 bg-slate-100 rounded-lg text-[11px] font-bold">
                        <button
                          type="button"
                          onClick={() => setStageView('grid')}
                          className={`px-2.5 py-1 rounded-md transition cursor-pointer flex items-center gap-1 ${
                            stageView === 'grid' ? 'bg-white text-blue-600 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <Grid className="w-3 h-3" />
                          <span>Page Grid</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setStageView('document')}
                          className={`px-2.5 py-1 rounded-md transition cursor-pointer flex items-center gap-1 ${
                            stageView === 'document' ? 'bg-white text-blue-600 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <FileText className="w-3 h-3" />
                          <span>Document View</span>
                        </button>
                      </div>

                      {stageView === 'grid' && splitMode === 'extract' && (
                        <div className="flex items-center gap-1.5 text-[11px]">
                          <button
                            type="button"
                            onClick={() => setSelectedPages(new Set(Array.from({ length: totalPages }, (_, i) => i + 1)))}
                            className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 font-bold text-slate-700 cursor-pointer"
                          >
                            All
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedPages(new Set())}
                            className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 font-bold text-slate-700 cursor-pointer"
                          >
                            Clear
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Stage Content: Either Full Document Reader OR Visual Page Grid */}
                  {stageView === 'document' && docBlobUrl ? (
                    <div className="rounded-2xl border border-slate-200 overflow-hidden bg-slate-900 shadow-sm">
                      <div className="bg-slate-800 text-slate-200 px-4 py-2.5 flex items-center justify-between text-xs border-b border-slate-700">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="w-4 h-4 text-blue-400 flex-shrink-0" />
                          <span className="font-bold text-white truncate max-w-[200px] sm:max-w-xs">{file.name}</span>
                          <span className="text-slate-400 font-mono text-[11px]">({totalPages} pages)</span>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <a
                            href={docBlobUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 rounded bg-slate-700 hover:bg-slate-600 text-white font-medium transition flex items-center gap-1 text-[11px]"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Open in Tab</span>
                          </a>
                        </div>
                      </div>
                      <object
                        data={docBlobUrl}
                        type="application/pdf"
                        className="w-full h-[520px] bg-slate-100"
                      >
                        <iframe
                          src={`${docBlobUrl}#toolbar=1`}
                          title="Uploaded Document View"
                          className="w-full h-full bg-white border-0"
                        />
                      </object>
                    </div>
                  ) : (
                    /* Thumbnail Cards Grid */
                    <div className="max-h-[480px] overflow-y-auto pr-1 py-1">
                      <div
                        className={`grid gap-3.5 ${
                          pagePreviews.length === 1
                            ? 'grid-cols-1 max-w-[240px] mx-auto'
                            : pagePreviews.length === 2
                            ? 'grid-cols-2 max-w-[460px] mx-auto'
                            : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4'
                        }`}
                      >
                        {pagePreviews.map((p, idx) => {
                          const pageNum = p.page_number;
                          const isExtractSelected = selectedPages.has(pageNum);

                          let rangeMatchIndex = -1;
                          if (splitMode === 'range') {
                            rangeMatchIndex = parsedRanges.findIndex((r) => pageNum >= r.start && pageNum <= r.end);
                          }

                          const chunkVal = Math.max(1, pagesPerSplit);
                          const isChunkCutBoundary = splitMode === 'chunk' && idx > 0 && idx % chunkVal === 0;

                          const hasValidImage = Boolean(p.image_data && !failedImages.has(pageNum));

                          return (
                            <React.Fragment key={pageNum}>
                              {/* Animated Physical Cutline */}
                              {isChunkCutBoundary && (
                                <div className="col-span-full my-1.5 flex items-center gap-2 py-1">
                                  <div className="h-px flex-1 bg-gradient-to-r from-transparent via-blue-300 to-transparent" />
                                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 border border-blue-200 text-blue-700 flex items-center gap-1 shadow-2xs">
                                    <Scissors className="w-3 h-3 text-blue-600" />
                                    <span>Split Cut • Generates Part {Math.floor(idx / chunkVal) + 1}</span>
                                  </span>
                                  <div className="h-px flex-1 bg-gradient-to-r from-transparent via-blue-300 to-transparent" />
                                </div>
                              )}

                              {/* Page Card */}
                              <div
                                onClick={() => {
                                  if (splitMode === 'extract') {
                                    togglePageSelection(pageNum);
                                  } else {
                                    setInspectModalPage(pageNum);
                                  }
                                }}
                                className={`group relative rounded-xl border transition-all overflow-hidden flex flex-col ${
                                  splitMode === 'extract'
                                    ? isExtractSelected
                                      ? 'border-blue-500 ring-2 ring-blue-500/30 bg-blue-50/20 cursor-pointer shadow-xs'
                                      : 'border-slate-200 bg-white opacity-60 hover:opacity-100 cursor-pointer'
                                    : splitMode === 'range'
                                    ? rangeMatchIndex !== -1
                                      ? 'border-blue-400 bg-blue-50/20 ring-1 ring-blue-300 shadow-2xs cursor-pointer'
                                      : 'border-slate-200 bg-slate-50 opacity-40 cursor-pointer'
                                    : 'border-slate-200 bg-white shadow-2xs hover:border-blue-400 cursor-pointer'
                                }`}
                              >
                                <div className="aspect-[3/4] bg-slate-50/50 flex items-center justify-center relative overflow-hidden p-1.5 border-b border-slate-100">
                                  {hasValidImage ? (
                                    <img
                                      src={resolveImageSrc(p.image_data)}
                                      alt=""
                                      className="w-full h-full object-contain rounded transition-transform group-hover:scale-[1.02]"
                                      loading="lazy"
                                      onError={() => {
                                        setFailedImages((prev) => new Set(prev).add(pageNum));
                                      }}
                                    />
                                  ) : (
                                    <div className="w-full h-full rounded-lg bg-white border border-slate-200/80 shadow-2xs flex flex-col items-center justify-center p-2 text-center select-none">
                                      <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center mb-1.5 shadow-2xs">
                                        <FileText className="w-4 h-4" />
                                      </div>
                                      <span className="text-[11px] font-bold text-slate-800">Page {pageNum}</span>
                                      <span className="text-[9px] text-slate-400">Preview</span>
                                    </div>
                                  )}

                                  {/* Hover Inspect Action */}
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setInspectModalPage(pageNum);
                                    }}
                                    className="absolute bottom-2 right-2 opacity-0 group-hover:opacity-100 p-1 rounded-md bg-slate-900/80 hover:bg-slate-900 text-white shadow-sm transition-all duration-150 cursor-pointer"
                                    title={`Inspect Page ${pageNum}`}
                                  >
                                    <Eye className="w-3 h-3" />
                                  </button>

                                  {splitMode === 'extract' && (
                                    <div className="absolute top-1.5 right-1.5">
                                      <div
                                        className={`w-4 h-4 rounded flex items-center justify-center transition ${
                                          isExtractSelected
                                            ? 'bg-blue-600 text-white shadow-xs'
                                            : 'bg-white/80 border border-slate-300 text-transparent'
                                        }`}
                                      >
                                        <Check className="w-3 h-3 stroke-[3]" />
                                      </div>
                                    </div>
                                  )}

                                  {splitMode === 'range' && rangeMatchIndex !== -1 && (
                                    <div className="absolute top-1 left-1">
                                      <span className="px-1 py-0.5 rounded text-[8px] font-bold bg-blue-600 text-white shadow-2xs">
                                        Part {rangeMatchIndex + 1}
                                      </span>
                                    </div>
                                  )}
                                </div>

                                <div className="p-1.5 text-center bg-white flex items-center justify-center gap-1">
                                  <span className="text-[11px] font-bold text-slate-700">Page {pageNum}</span>
                                </div>
                              </div>
                            </React.Fragment>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* ══════════════════════════════════════════════════════════════════════
              RIGHT COLUMN (5 COLS ON DESKTOP): STUDIO PARAMETERS & ACTION CONSOLE
              (Exact rounded card layout from user screenshot, upgraded to advanced)
          ══════════════════════════════════════════════════════════════════════ */}
          <div className="lg:col-span-5 xl:col-span-5 sticky top-24">
            {!file ? (
              /* State 1: When Opening Split PDF (How to Upload Step & Workflow Card matching user screenshot) */
              <div className="rounded-3xl bg-white border border-slate-200/90 shadow-xl p-6 sm:p-7 space-y-5">
                {/* 1. Tool Identity Header */}
                <div className="flex items-start gap-3.5 pb-4 border-b border-slate-100">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-50 to-indigo-50 border border-blue-200/80 flex items-center justify-center text-2xl flex-shrink-0 shadow-2xs">
                    <Scissors className="w-6 h-6 text-blue-600" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-tight">
                      Split PDF Pages
                    </h2>
                    <p className="text-slate-500 text-xs mt-1 leading-relaxed">
                      Divide PDF documents into individual pages, custom page ranges, or specific intervals in seconds.
                    </p>
                  </div>
                </div>

                {/* 2. Specifications Box (Exact Match to User Screenshot) */}
                <div className="rounded-2xl bg-slate-50/80 border border-slate-200/80 p-4 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span>Accepted Formats</span>
                    <span className="text-slate-600 font-mono text-[11px] font-bold">PDF, Single Document</span>
                  </div>
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span>Specifications</span>
                    <span className="text-slate-600 font-mono text-[11px]">Max 50MB • Lossless Quality</span>
                  </div>
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span>Processing Engine</span>
                    <span className="text-blue-600 font-mono text-[11px] flex items-center gap-1 font-bold">
                      <Zap className="w-3.5 h-3.5 text-blue-600" />
                      <span>Lossless 64-bit Engine</span>
                    </span>
                  </div>
                </div>

                {/* 3. PROCESSING WORKFLOW (1, 2, 3 Steps - Identical to User Screenshot) */}
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 uppercase tracking-wider">
                    <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
                    <span>Processing Workflow</span>
                  </div>
                  <div className="space-y-2 text-xs text-slate-600">
                    <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-100 flex items-center gap-2.5">
                      <div className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center text-[10px] font-bold flex-shrink-0">
                        1
                      </div>
                      <span>
                        <strong className="text-slate-900">Upload Document:</strong> Drop file or browse on left canvas
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center gap-2.5">
                      <div className="w-5 h-5 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center text-[10px] font-bold flex-shrink-0">
                        2
                      </div>
                      <span>
                        <strong className="text-slate-900">Choose Split Strategy:</strong> Pick page chunks, custom ranges, or visual pages
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center gap-2.5">
                      <div className="w-5 h-5 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center text-[10px] font-bold flex-shrink-0">
                        3
                      </div>
                      <span>
                        <strong className="text-slate-900">Instant Download:</strong> Export split PDF files with zero waiting
                      </span>
                    </div>
                  </div>
                </div>


                {/* 5. Trust Badges Footer */}
                <div className="flex items-center justify-between text-xs text-slate-400 border-t border-slate-100 pt-3">
                  <span className="flex items-center gap-1.5 font-medium">
                    <Lock className="w-3.5 h-3.5 text-slate-400" />
                    <span>256-bit SSL</span>
                  </span>
                  <span className="flex items-center gap-1.5 font-medium text-emerald-600/90">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Zero-Retention</span>
                  </span>
                </div>
              </div>
            ) : (
              /* State 2: When File is Loaded -> Parameters & Options Studio Console */
              <div className="rounded-3xl bg-white border border-slate-200/90 shadow-xl p-6 sm:p-7 space-y-6">
              {/* 1. Tool Identity Header (Scissors icon in square + Title + Subtitle) */}
              <div className="flex items-start gap-3.5 pb-4 border-b border-slate-100">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-50 to-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center text-2xl flex-shrink-0 shadow-2xs">
                  <Scissors className="w-6 h-6 text-blue-600" />
                </div>
                <div className="min-w-0">
                  <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-tight">
                    PDF Splitter
                  </h1>
                  <p className="text-slate-500 text-xs mt-0.5">
                    Split a PDF document into smaller page chunks
                  </p>
                </div>
              </div>

              {/* 2. PARAMETERS & OPTIONS SECTION HEADER */}
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs font-bold text-blue-600 uppercase tracking-wider">
                  <span className="flex items-center gap-1.5">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600" />
                    <span>Parameters & Options</span>
                  </span>
                </div>

                {/* Strategy Tabs */}
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
                  {[
                    { id: 'chunk', label: 'Page Chunks', icon: Layers },
                    { id: 'range', label: 'Custom Ranges', icon: SlidersHorizontal },
                    { id: 'extract', label: 'Extract Pages', icon: CheckSquare },
                    { id: 'even_odd', label: 'Even / Odd', icon: Sparkles },
                  ].map((tab) => {
                    const active = splitMode === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setSplitMode(tab.id as SplitMode)}
                        className={`py-1.5 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                          active
                            ? 'bg-white text-blue-600 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <tab.icon className="w-3.5 h-3.5" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Mode Option Card (Matching Parameter Card in Screenshot) */}
                <div className="rounded-2xl p-4 bg-slate-50/70 border border-slate-200/80 space-y-3">
                  {/* Mode 1: Chunks Mode */}
                  {splitMode === 'chunk' && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                          Pages Per Split File
                        </label>
                        <span className="text-[11px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
                          {pagesPerSplit} {pagesPerSplit === 1 ? 'Page' : 'Pages'} / Document
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPagesPerSplit((p) => Math.max(1, p - 1))}
                          className="w-9 h-9 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-black text-sm flex items-center justify-center cursor-pointer shadow-2xs"
                        >
                          -
                        </button>
                        <input
                          id="pdf-split-pages"
                          type="number"
                          min={1}
                          max={file ? totalPages : 500}
                          value={pagesPerSplit}
                          onChange={(e) => setPagesPerSplit(Math.max(1, Number(e.target.value) || 1))}
                          className="flex-1 py-2 px-3 rounded-xl border border-slate-300 text-center font-bold text-slate-900 text-sm bg-white focus:border-blue-500 focus:ring-1 focus:ring-blue-500 shadow-2xs"
                        />
                        <button
                          type="button"
                          onClick={() => setPagesPerSplit((p) => Math.min(file ? totalPages : 500, p + 1))}
                          className="w-9 h-9 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-black text-sm flex items-center justify-center cursor-pointer shadow-2xs"
                        >
                          +
                        </button>
                      </div>

                      {/* Presets */}
                      <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                        {[
                          { label: 'Every 1', val: 1 },
                          { label: 'Every 2', val: 2 },
                          { label: 'Every 5', val: 5 },
                          { label: 'Half', val: Math.max(1, Math.ceil(totalPages / 2)) },
                        ].map((p) => (
                          <button
                            key={p.label}
                            type="button"
                            onClick={() => setPagesPerSplit(p.val)}
                            className={`py-1 px-1.5 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                              pagesPerSplit === p.val
                                ? 'bg-blue-50 border-blue-300 text-blue-700 shadow-2xs'
                                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>

                      <p className="text-xs text-slate-500 mt-1 font-medium">
                        E.g., 1 splits every single page into an individual PDF
                      </p>
                    </div>
                  )}

                  {/* Mode 2: Custom Ranges */}
                  {splitMode === 'range' && (
                    <div className="space-y-2">
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                        Page Ranges (Comma Separated)
                      </label>
                      <input
                        type="text"
                        value={customRangesStr}
                        onChange={(e) => setCustomRangesStr(e.target.value)}
                        placeholder="e.g., 1-2, 3-4, 5-8"
                        className="w-full py-2 px-3 rounded-xl border border-slate-300 text-xs font-mono text-slate-900 bg-white focus:border-blue-500 focus:ring-1 focus:ring-blue-500 shadow-2xs"
                      />
                      <p className="text-xs text-slate-500 font-medium">
                        E.g., 1-3, 4-6 splits pages into two respective PDF files
                      </p>
                    </div>
                  )}

                  {/* Mode 3: Extract Pages */}
                  {splitMode === 'extract' && (
                    <div className="space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-700 uppercase tracking-wider">Pages Picked</span>
                        <span className="font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
                          {selectedPages.size} of {totalPages} Selected
                        </span>
                      </div>
                      <div className="space-y-1.5 pt-1">
                        <label className="flex items-center gap-2 p-2 rounded-lg bg-white border border-slate-200 cursor-pointer">
                          <input
                            type="radio"
                            name="extract_opt"
                            checked={mergeExtracted}
                            onChange={() => setMergeExtracted(true)}
                            className="text-blue-600"
                          />
                          <span className="font-semibold text-slate-800">Combine into 1 Single PDF</span>
                        </label>
                        <label className="flex items-center gap-2 p-2 rounded-lg bg-white border border-slate-200 cursor-pointer">
                          <input
                            type="radio"
                            name="extract_opt"
                            checked={!mergeExtracted}
                            onChange={() => setMergeExtracted(false)}
                            className="text-blue-600"
                          />
                          <span className="font-semibold text-slate-800">Separate Individual Files</span>
                        </label>
                      </div>
                    </div>
                  )}

                  {/* Mode 4: Even/Odd */}
                  {splitMode === 'even_odd' && (
                    <div className="text-xs text-slate-600 space-y-1">
                      <p className="font-bold text-slate-800">2 Output Files Generated:</p>
                      <p>• Odd Pages Document: Pages 1, 3, 5, 7...</p>
                      <p>• Even Pages Document: Pages 2, 4, 6, 8...</p>
                    </div>
                  )}
                </div>

                {/* Live Forecast Pill */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span className="flex items-center gap-1.5 text-blue-600">
                      <Info className="w-3.5 h-3.5" />
                      <span>Output Forecast</span>
                    </span>
                    <span className="font-bold font-mono text-slate-900">
                      {outputForecast.count} {outputForecast.count === 1 ? 'Output File' : 'Output Files'}
                    </span>
                  </div>
                  <div className="max-h-24 overflow-y-auto space-y-1 pr-1">
                    {outputForecast.items.map((item, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between text-[11px] p-1.5 rounded-lg bg-white border border-slate-200/60 font-mono"
                      >
                        <span className="truncate text-slate-800 max-w-[190px]">{item.filename}</span>
                        <span className="text-slate-500 font-sans font-medium">{item.range}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Error Banner */}
                {error && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 flex-shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                {/* Split Action Button */}
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={handleExecuteSplit}
                  className={`w-full py-4 text-base font-black flex items-center justify-center gap-2 rounded-2xl shadow-lg transition-all ${
                    isProcessing
                      ? 'bg-slate-100 border border-slate-200 text-slate-400 cursor-not-allowed'
                      : !file
                      ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-500/25 cursor-pointer'
                      : 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-500/25 hover:shadow-blue-500/40 hover:scale-[1.01] cursor-pointer'
                  }`}
                >
                  {isProcessing ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>Splitting PDF ({processProgress}%)...</span>
                    </>
                  ) : !file ? (
                    <>
                      <Upload className="w-5 h-5" />
                      <span>Select PDF to Split</span>
                    </>
                  ) : (
                    <>
                      <Scissors className="w-5 h-5" />
                      <span>
                        {splitMode === 'extract'
                          ? `Extract ${selectedPages.size} ${selectedPages.size === 1 ? 'Page' : 'Pages'}`
                          : `Split into ${outputForecast.count} ${outputForecast.count === 1 ? 'PDF' : 'PDFs'}`}
                      </span>
                      <span className="hidden sm:inline-block ml-auto text-[10px] uppercase font-mono px-2 py-0.5 rounded font-bold bg-white/20 text-white">
                        Enter ↵
                      </span>
                    </>
                  )}
                </button>
              </div>

              {/* 3. Result Section (after split) */}
              {results && (
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-3 pt-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-800 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>Ready ({results.length} Files)</span>
                    </span>
                    <button
                      type="button"
                      onClick={handleDownloadAll}
                      className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer shadow-2xs"
                    >
                      <Download className="w-3 h-3" />
                      <span>Download All</span>
                    </button>
                  </div>

                  <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                    {results.map((part) => (
                      <div
                        key={part.part}
                        className="flex items-center justify-between p-2 rounded-xl bg-white border border-emerald-100 text-xs shadow-2xs"
                      >
                        <span className="truncate text-slate-800 font-mono text-[11px] max-w-[170px]" title={part.filename}>
                          {part.filename}
                        </span>
                        {part.localResult ? (
                          <button
                            type="button"
                            onClick={() => downloadLocalPDF(part.localResult!)}
                            className="text-blue-600 hover:underline font-bold text-xs flex items-center gap-1 cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
                            <span>Download</span>
                          </button>
                        ) : part.download_url ? (
                          <button
                            type="button"
                            onClick={() => downloadFile(part.download_url!, part.filename)}
                            className="text-blue-600 hover:underline font-bold text-xs flex items-center gap-1 cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
                            <span>Download</span>
                          </button>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 4. Trust Badges Footer (Exact match with user screenshot) */}
              <div className="flex items-center justify-between text-xs text-slate-400 border-t border-slate-100 pt-3">
                <span className="flex items-center gap-1.5 font-medium">
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                  <span>256-bit SSL</span>
                </span>
                <span className="flex items-center gap-1.5 font-medium text-emerald-600/90">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Zero-Retention</span>
                </span>
              </div>
            </div>
          )}
        </div>
        </div>
      </div>

      {/* Page Inspection Lightbox Modal - Perfectly Centered, z-[999] above navbar, Viewport-bounded */}
      {inspectModalPage !== null && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setInspectModalPage(null);
          }}
          className="fixed inset-0 z-[999] bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
        >
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[85vh] flex flex-col border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150 my-auto">
            {/* Modal Header */}
            <div className="p-3.5 sm:p-4 border-b border-slate-100 flex items-center justify-between flex-shrink-0 bg-white">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-bold text-slate-900 text-sm whitespace-nowrap">
                  Page {inspectModalPage} of {totalPages}
                </span>
                <span className="text-xs text-slate-400 font-mono truncate max-w-[200px]" title={file?.name}>
                  ({file?.name})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setInspectModalPage(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                title="Close (Esc)"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Content - Fully Centered & Max 48vh so it never overflows viewport */}
            <div className="p-3.5 sm:p-4 bg-slate-100/70 flex items-center justify-center flex-1 min-h-0 overflow-auto">
              {pagePreviews.find((p) => p.page_number === inspectModalPage)?.image_data &&
              !failedImages.has(inspectModalPage) ? (
                <img
                  src={resolveImageSrc(pagePreviews.find((p) => p.page_number === inspectModalPage)?.image_data)}
                  alt={`Page ${inspectModalPage}`}
                  className="max-h-[48vh] max-w-full object-contain rounded-lg shadow-md border border-slate-200 bg-white select-none"
                />
              ) : docBlobUrl ? (
                <iframe
                  src={`${docBlobUrl}#page=${inspectModalPage}&toolbar=0`}
                  title={`Page ${inspectModalPage}`}
                  className="w-full h-[320px] rounded-lg border border-slate-200 bg-white"
                />
              ) : (
                <div className="text-center p-6 text-slate-500">
                  <FileText className="w-10 h-10 mx-auto mb-2 text-slate-400" />
                  <p className="font-bold text-sm">Page {inspectModalPage}</p>
                </div>
              )}
            </div>

            {/* Modal Footer Controls */}
            <div className="p-3 sm:p-3.5 border-t border-slate-100 bg-white flex items-center justify-between flex-shrink-0">
              <button
                type="button"
                disabled={inspectModalPage <= 1}
                onClick={() => setInspectModalPage((prev) => (prev ? Math.max(1, prev - 1) : 1))}
                className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Previous
              </button>

              <span className="text-xs font-medium text-slate-500">
                {splitMode === 'chunk' && (
                  <>Part {Math.floor((inspectModalPage - 1) / Math.max(1, pagesPerSplit)) + 1}</>
                )}
                {splitMode === 'extract' && (
                  <button
                    type="button"
                    onClick={() => togglePageSelection(inspectModalPage)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                      selectedPages.has(inspectModalPage)
                        ? 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                        : 'bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100'
                    }`}
                  >
                    {selectedPages.has(inspectModalPage) ? 'Deselect Page' : 'Select for Extract'}
                  </button>
                )}
              </span>

              <button
                type="button"
                disabled={inspectModalPage >= totalPages}
                onClick={() => setInspectModalPage((prev) => (prev ? Math.min(totalPages, prev + 1) : totalPages))}
                className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PDFSplitStudio;
