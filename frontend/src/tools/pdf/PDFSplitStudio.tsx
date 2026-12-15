import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useDropzone } from 'react-dropzone';
import {
  Scissors, FileText, CheckCircle2, AlertCircle, Download,
  Loader2, Zap, ShieldCheck, Check, Grid,
  CheckSquare, Layers, Info, SlidersHorizontal, Upload,
  Lock, ExternalLink, Eye, X, ChevronLeft, ChevronRight
} from 'lucide-react';
import api from '@/api/client';
import toast from 'react-hot-toast';
import { BackToToolsButton } from '@/components/BackToToolsButton';
import { GuestModeBanner } from '../common/GuestModeBanner';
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
import { CustomOutputNameField, sanitizeFilenameInput, buildFinalFilename } from '../common/CustomOutputNameField';
import { ToolSpecsCard } from '../common/ToolSpecsCard';
import { ToolWorkflowSteps } from '../common/ToolWorkflowSteps';
import { SeoHead } from '@/components/SeoHead';
import { SubscriptionDownloadGate, SubscriptionRequiredModal } from '@/components/SubscriptionDownloadGate';
import { useToolSubscriptionGate } from '@/hooks/useToolSubscriptionGate';
import { useToolKeyboardAndPaste } from '@/hooks/useToolKeyboardAndPaste';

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
  const gate = useToolSubscriptionGate('pdf-split', 'Split PDF');
  const [showUpgradeModal, setShowUpgradeModal] = useState<boolean>(false);
  const [file, setFile] = useState<File | null>(null);
  const [splitMode, setSplitMode] = useState<SplitMode>('chunk');
  const [pagesPerSplit, setPagesPerSplit] = useState<number>(1);
  const [customRangesStr, setCustomRangesStr] = useState<string>('1-2, 3-4');
  const [selectedPages, setSelectedPages] = useState<Set<number>>(new Set());
  const [mergeExtracted, setMergeExtracted] = useState<boolean>(true);
  const [useLocalEngine, setUseLocalEngine] = useState<boolean>(true);
  const [customFilename, setCustomFilename] = useState<string>('');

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
    setCustomFilename(`${selectedFile.name.replace(/\.[^/.]+$/, '')}_split.pdf`);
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

  // Global Ctrl+V paste, Enter to split & Escape to close inspect modal handled cleanly below via shared hook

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
    const rawBase = customFilename.trim()
      ? customFilename.trim().replace(/\.pdf$/i, '')
      : file
        ? file.name.replace(/\.pdf$/i, '')
        : 'document';
    const base = sanitizeFilenameInput(rawBase) || 'document';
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
  }, [file, customFilename, splitMode, pagesPerSplit, totalPages, parsedRanges, selectedPages, mergeExtracted]);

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

        const rawBase = customFilename.trim()
          ? customFilename.trim().replace(/\.pdf$/i, '')
          : file.name.replace(/\.pdf$/i, '');
        const base = sanitizeFilenameInput(rawBase) || 'split_document';

        const formattedResults: SplitPartOutput[] = localOutputs.map((res, idx) => {
          let customName = res.filename;
          if (customFilename.trim()) {
            if (localOutputs.length === 1) {
              customName = buildFinalFilename(customFilename, `${base}.pdf`, 'pdf');
            } else {
              customName = `${base}_part_${idx + 1}.pdf`;
            }
          }
          res.filename = customName;
          return {
            part: idx + 1,
            filename: customName,
            localResult: res,
            pageRangeStr: `${res.pageCount} ${res.pageCount === 1 ? 'Page' : 'Pages'}`,
            sizeBytes: res.sizeBytes,
          };
        });

        setResults(formattedResults);
        toast.success(`Successfully split into ${formattedResults.length} PDF documents!`);
        return;
      }

      // Cloud Server Processing
      setProcessProgress(40);
      const rawBase = customFilename.trim()
        ? customFilename.trim().replace(/\.pdf$/i, '')
        : file.name.replace(/\.pdf$/i, '');
      const base = sanitizeFilenameInput(rawBase) || 'split_document';

      const fd = new FormData();
      fd.append('file', file);
      fd.append('split_mode', splitMode);
      fd.append('custom_filename', base);

      if (splitMode === 'chunk') {
        fd.append('pages_per_split', String(Math.max(1, pagesPerSplit)));
      } else if (splitMode === 'range') {
        fd.append('ranges', customRangesStr);
      } else if (splitMode === 'even_odd') {
        fd.append('split_mode', 'even_odd');
      } else if (splitMode === 'extract') {
        const extractFd = new FormData();
        extractFd.append('file', file);
        extractFd.append('custom_filename', base);
        const sorted = Array.from(selectedPages).sort((a, b) => a - b);
        extractFd.append('pages', sorted.join(','));

        const extRes = await api.post('/pdf/extract-pages', extractFd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });

        setProcessProgress(100);
        if (extRes.data && extRes.data.download_url) {
          const finalExtractedName = buildFinalFilename(
            customFilename,
            extRes.data.filename || `${base}_extracted.pdf`,
            'pdf'
          );
          setResults([
            {
              part: 1,
              filename: finalExtractedName,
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
        const formatted: SplitPartOutput[] = res.data.parts.map((p: any) => {
          const partFilename = customFilename.trim()
            ? `${base}_part_${p.part}.pdf`
            : p.filename;
          return {
            part: p.part,
            filename: partFilename,
            download_url: p.download_url,
            pageRangeStr: `Part ${p.part}`,
          };
        });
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
    if (gate.isSubscriptionLocked) {
      setShowUpgradeModal(true);
      return;
    }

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

  // Global Ctrl+V paste, Enter to split & Escape to close modal
  useToolKeyboardAndPaste({
    acceptExtensions: ['pdf'],
    multiple: false,
    onPasteFiles: (pasted) => handleLoadPDF(pasted[0]),
    pasteToastLabel: 'PDF Splitter',
    unsupportedPasteMessage: 'Only PDF files can be pasted into PDF Splitter.',
    onSubmit: () => handleExecuteSplit(),
    canSubmit: Boolean(file && !isProcessing && !results && inspectModalPage === null),
    onEscape: () => setInspectModalPage(null),
    canEscape: inspectModalPage !== null,
  });

  return (
    <div className="bg-transparent pt-[66px] sm:pt-[72px] pb-4 sm:pb-6 px-3 sm:px-6 lg:px-8 relative z-10 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <SeoHead toolId="pdf-split" canonicalPath="/tools/pdf/split" />
      <div className="max-w-7xl mx-auto space-y-2.5 sm:space-y-3">
        {/* Navigation & Header Command Bar */}
        <div className="flex items-center justify-between gap-2.5 sm:gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <BackToToolsButton
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white text-xs sm:text-sm font-semibold transition-all shadow-2xs border border-slate-200/80 dark:border-slate-700/80 whitespace-nowrap shrink-0"
            />
            <div className="h-4 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block" />
            <div className="hidden sm:flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
              <span className="font-bold text-slate-800 dark:text-slate-200">PDF Splitter</span>
              <span>•</span>
              <span className="text-slate-400 dark:text-slate-500">PDF Studio</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Keyboard shortcut hint */}
            <div className="hidden md:flex items-center gap-1.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-1 rounded-lg">
              <span>Shortcuts:</span>
              <kbd className="bg-white dark:bg-slate-700 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-600 shadow-2xs font-semibold text-slate-700 dark:text-slate-200">Enter ↵</kbd>
              <span>Run</span>
              <kbd className="bg-white dark:bg-slate-700 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-600 shadow-2xs font-semibold text-slate-700 dark:text-slate-200">Ctrl+V</kbd>
              <span>Paste</span>
            </div>

            {/* In-Browser Engine Toggle */}
            <button
              type="button"
              onClick={() => setUseLocalEngine(!useLocalEngine)}
              title={useLocalEngine ? 'In-Browser Processing Active (Fastest & 100% Private)' : 'Switch to Cloud Processing'}
              className={`flex items-center gap-1.5 text-xs font-semibold px-2.5 sm:px-3 py-1 rounded-full border shadow-2xs transition cursor-pointer whitespace-nowrap shrink-0 ${useLocalEngine
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                  : 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                }`}
            >
              {useLocalEngine ? (
                <>
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>⚡ Instant In-Browser</span>
                </>
              ) : (
                <>
                  <Zap className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Cloud Server</span>
                </>
              )}
            </button>
          </div>
        </div>

        <GuestModeBanner />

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
                className={`relative rounded-3xl border-2 border-dashed p-8 sm:p-14 text-center transition-all cursor-pointer bg-white/90 dark:bg-slate-900/90 backdrop-blur-xs min-h-[480px] sm:min-h-[520px] flex flex-col items-center justify-center ${isDragActive
                    ? 'border-brand-500 bg-brand-50/60 dark:bg-brand-950/40 shadow-xl scale-[1.006]'
                    : 'border-slate-300 dark:border-slate-700 hover:border-brand-400 dark:hover:border-brand-500 hover:shadow-lg'
                  }`}
              >
                <input {...getInputProps()} />
                <div className="w-16 h-16 rounded-2xl bg-brand-50 dark:bg-slate-800 text-brand-600 dark:text-brand-400 flex items-center justify-center mb-5 shadow-xs border border-brand-100/90 dark:border-slate-700">
                  <Upload className="w-8 h-8 stroke-[2.2]" />
                </div>
                <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mb-2 tracking-tight">
                  {isDragActive ? 'Release to Load Document!' : 'Drag & Drop File Here'}
                </h2>
                <p className="text-slate-500 dark:text-slate-400 text-xs sm:text-sm font-normal max-w-sm mx-auto mb-6 leading-relaxed">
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
                    className="inline-flex items-center justify-center gap-2.5 py-3.5 px-8 text-sm sm:text-base font-bold rounded-xl bg-brand-600 hover:bg-brand-700 text-white shadow-md shadow-brand-500/25 transition-all duration-200 cursor-pointer active:scale-95"
                  >
                    <Upload className="w-4 h-4 sm:w-5 sm:h-5" />
                    <span>Browse From Computer</span>
                  </button>
                </div>

                {/* Formats & Limit Badge */}
                <div className="flex items-center justify-center gap-2 text-xs text-slate-400 dark:text-slate-500">
                  <span className="font-mono bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-0.5 rounded-md font-bold text-slate-700 dark:text-slate-300 uppercase">
                    PDF
                  </span>
                  <span>Max 50MB</span>
                </div>

                <div className="mt-4 text-xs text-slate-400 dark:text-slate-500 font-medium">
                  💡 Tip: You can also paste copied files directly with{' '}
                  <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-mono font-bold text-[11px]">
                    Ctrl+V
                  </kbd>
                </div>
              </div>
            ) : (
              /* State B: Document Loaded Stage (File Card + Visual Page Stage with Cutlines) */
              <div className="space-y-4">
                {/* Document Information Card */}
                <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xs flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-slate-800 border border-blue-200 dark:border-slate-700 text-blue-600 dark:text-blue-400 flex items-center justify-center flex-shrink-0">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate" title={file.name}>
                        {file.name}
                      </h3>
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        <span className="font-mono font-semibold">{(file.size / 1024 / 1024).toFixed(2)} MB</span>
                        <span>•</span>
                        <span className="px-2 py-0.2 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold border border-blue-200/60 dark:border-blue-800">
                          {totalPages} {totalPages === 1 ? 'Page' : 'Pages'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setFile(null);
                        setResults(null);
                      }}
                      className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition border border-slate-200 dark:border-slate-700 cursor-pointer"
                    >
                      Replace File
                    </button>
                  </div>
                </div>

                {/* Interactive Visual Page Stage */}
                <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-sm space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 border-b border-slate-100 dark:border-slate-800 pb-3">
                    <div className="flex items-center gap-2">
                      <Grid className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      <h4 className="text-xs font-bold text-slate-800 dark:text-white uppercase tracking-wider">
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
                      <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg text-[11px] font-bold">
                        <button
                          type="button"
                          onClick={() => setStageView('grid')}
                          className={`px-2.5 py-1 rounded-md transition cursor-pointer flex items-center gap-1 ${stageView === 'grid' ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-300 shadow-2xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                        >
                          <Grid className="w-3 h-3" />
                          <span>Page Grid</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setStageView('document')}
                          className={`px-2.5 py-1 rounded-md transition cursor-pointer flex items-center gap-1 ${stageView === 'document' ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-300 shadow-2xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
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
                            className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            All
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedPages(new Set())}
                            className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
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
                        className={`grid gap-3.5 ${pagePreviews.length === 1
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
                                className={`group relative rounded-xl border transition-all overflow-hidden flex flex-col ${splitMode === 'extract'
                                    ? isExtractSelected
                                      ? 'border-blue-500 ring-2 ring-blue-500/30 bg-blue-50/20 dark:bg-blue-950/40 cursor-pointer shadow-xs'
                                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 opacity-60 hover:opacity-100 cursor-pointer'
                                    : splitMode === 'range'
                                      ? rangeMatchIndex !== -1
                                        ? 'border-blue-400 bg-blue-50/20 dark:bg-blue-950/40 ring-1 ring-blue-300 dark:ring-blue-800 shadow-2xs cursor-pointer'
                                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 opacity-40 cursor-pointer'
                                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-2xs hover:border-blue-400 cursor-pointer'
                                  }`}
                              >
                                <div className="aspect-[3/4] bg-slate-50/50 dark:bg-slate-900/50 flex items-center justify-center relative overflow-hidden p-1.5 border-b border-slate-100 dark:border-slate-700">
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
                                    <div className="w-full h-full rounded-lg bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 shadow-2xs flex flex-col items-center justify-center p-2 text-center select-none">
                                      <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-slate-700 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-1.5 shadow-2xs">
                                        <FileText className="w-4 h-4" />
                                      </div>
                                      <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200">Page {pageNum}</span>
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
                                        className={`w-4 h-4 rounded flex items-center justify-center transition ${isExtractSelected
                                            ? 'bg-blue-600 text-white shadow-xs'
                                            : 'bg-white/80 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 text-transparent'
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

                                <div className="p-1.5 text-center bg-white dark:bg-slate-800 flex items-center justify-center gap-1">
                                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">Page {pageNum}</span>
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
              <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xl p-4 sm:p-5 space-y-3">
                {/* 1. Tool Identity Header */}
                <div className="flex items-start gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-brand-50 to-indigo-50 dark:from-brand-950/60 dark:to-indigo-950/40 border border-brand-200/80 dark:border-brand-800/80 flex items-center justify-center text-2xl flex-shrink-0 shadow-2xs">
                    <Scissors className="w-6 h-6 text-brand-600 dark:text-brand-400" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight leading-tight">
                      Split PDF Pages
                    </h2>
                    <p className="text-slate-500 dark:text-slate-400 text-xs mt-1 leading-relaxed">
                      Divide PDF documents into individual pages, custom page ranges, or specific intervals in seconds.
                    </p>
                  </div>
                </div>

                {/* 2. Specifications Box */}
                <ToolSpecsCard
                  acceptedFormats={['PDF', 'Single Document']}
                  maxSizeMB={50}
                  engineName="Lossless 64-bit Engine"
                />

                {/* 3. PROCESSING WORKFLOW */}
                <ToolWorkflowSteps
                  steps={[
                    { step: 1, title: 'Upload Document', desc: 'Drop file or browse on left canvas' },
                    { step: 2, title: 'Choose Split Strategy', desc: 'Pick page chunks, custom ranges, or visual pages' },
                    { step: 3, title: 'Instant Download', desc: 'Export split PDF files with zero waiting' },
                  ]}
                />

                {/* 5. Trust Badges Footer */}
                <div className="flex items-center justify-between text-xs text-slate-400 dark:text-slate-500 border-t border-slate-100 dark:border-slate-800 pt-2">
                  <span className="flex items-center gap-1.5 font-medium">
                    <Lock className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                    <span>256-bit SSL</span>
                  </span>
                  <span className="flex items-center gap-1.5 font-medium text-emerald-600/90 dark:text-emerald-400">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Zero-Retention</span>
                  </span>
                </div>
              </div>
            ) : (
              /* State 2: When File is Loaded -> Parameters & Options Studio Console */
              <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xl p-4 sm:p-5 space-y-3.5">
                {/* 1. Tool Identity Header (Scissors icon in square + Title + Subtitle) */}
                <div className="flex items-start gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-50 to-blue-50 dark:from-indigo-950/60 dark:to-blue-950/40 border border-blue-100 dark:border-blue-900 text-blue-600 dark:text-blue-400 flex items-center justify-center text-2xl flex-shrink-0 shadow-2xs">
                    <Scissors className="w-6 h-6 text-blue-600 dark:text-blue-400" />
                  </div>
                  <div className="min-w-0">
                    <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight leading-tight">
                      PDF Splitter
                    </h1>
                    <p className="text-slate-500 dark:text-slate-400 text-xs mt-0.5">
                      Split a PDF document into smaller page chunks
                    </p>
                  </div>
                </div>

                {/* 2. PARAMETERS & OPTIONS SECTION HEADER */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider">
                    <span className="flex items-center gap-1.5">
                      <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      <span>Parameters & Options</span>
                    </span>
                  </div>

                  {/* Strategy Tabs */}
                  <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                    {[
                      { id: 'chunk', label: 'Page Chunks', icon: Layers },
                      { id: 'range', label: 'Custom Ranges', icon: SlidersHorizontal },
                      { id: 'extract', label: 'Extract Pages', icon: CheckSquare },
                      { id: 'even_odd', label: 'Even / Odd', icon: Grid },
                    ].map((tab) => {
                      const active = splitMode === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setSplitMode(tab.id as SplitMode)}
                          className={`py-1.5 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${active
                              ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-300 shadow-xs'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                        >
                          <tab.icon className="w-3.5 h-3.5" />
                          <span>{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Mode Option Card (Matching Parameter Card in Screenshot) */}
                  <div className="rounded-2xl p-4 bg-slate-50/70 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 space-y-3">
                    {/* Mode 1: Chunks Mode */}
                    {splitMode === 'chunk' && (
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                            Pages Per Split File
                          </label>
                          <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded-full border border-blue-200 dark:border-blue-800">
                            {pagesPerSplit} {pagesPerSplit === 1 ? 'Page' : 'Pages'} / Document
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setPagesPerSplit((p) => Math.max(1, p - 1))}
                            className="w-9 h-9 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-black text-sm flex items-center justify-center cursor-pointer shadow-2xs"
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
                            className="flex-1 py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-center font-bold text-slate-900 dark:text-white text-sm bg-white dark:bg-slate-900 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 shadow-2xs"
                          />
                          <button
                            type="button"
                            onClick={() => setPagesPerSplit((p) => Math.min(file ? totalPages : 500, p + 1))}
                            className="w-9 h-9 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-black text-sm flex items-center justify-center cursor-pointer shadow-2xs"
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
                              className={`py-1 px-1.5 rounded-lg text-[10px] font-bold border transition cursor-pointer ${pagesPerSplit === p.val
                                  ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300 shadow-2xs'
                                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                                }`}
                            >
                              {p.label}
                            </button>
                          ))}
                        </div>

                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium">
                          E.g., 1 splits every single page into an individual PDF
                        </p>
                      </div>
                    )}

                    {/* Mode 2: Custom Ranges */}
                    {splitMode === 'range' && (
                      <div className="space-y-2">
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                          Page Ranges (Comma Separated)
                        </label>
                        <input
                          type="text"
                          value={customRangesStr}
                          onChange={(e) => setCustomRangesStr(e.target.value)}
                          placeholder="e.g., 1-2, 3-4, 5-8"
                          className="w-full py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white bg-white dark:bg-slate-900 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 shadow-2xs"
                        />
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                          E.g., 1-3, 4-6 splits pages into two respective PDF files
                        </p>
                      </div>
                    )}

                    {/* Mode 3: Extract Pages */}
                    {splitMode === 'extract' && (
                      <div className="space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">Pages Picked</span>
                          <span className="font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded-full border border-blue-200 dark:border-blue-800">
                            {selectedPages.size} of {totalPages} Selected
                          </span>
                        </div>
                        <div className="space-y-1.5 pt-1">
                          <label className="flex items-center gap-2 p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                            <input
                              type="radio"
                              name="extract_opt"
                              checked={mergeExtracted}
                              onChange={() => setMergeExtracted(true)}
                              className="text-blue-600"
                            />
                            <span className="font-semibold text-slate-800 dark:text-slate-200">Combine into 1 Single PDF</span>
                          </label>
                          <label className="flex items-center gap-2 p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                            <input
                              type="radio"
                              name="extract_opt"
                              checked={!mergeExtracted}
                              onChange={() => setMergeExtracted(false)}
                              className="text-blue-600"
                            />
                            <span className="font-semibold text-slate-800 dark:text-slate-200">Separate Individual Files</span>
                          </label>
                        </div>
                      </div>
                    )}

                    {/* Mode 4: Even/Odd */}
                    {splitMode === 'even_odd' && (
                      <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1">
                        <p className="font-bold text-slate-800 dark:text-slate-200">2 Output Files Generated:</p>
                        <p>• Odd Pages Document: Pages 1, 3, 5, 7...</p>
                        <p>• Even Pages Document: Pages 2, 4, 6, 8...</p>
                      </div>
                    )}
                  </div>

                  {/* Custom Output Name Field */}
                  <CustomOutputNameField
                    value={customFilename}
                    onChange={setCustomFilename}
                    extension="pdf"
                    label="Custom Output Name / Prefix"
                    defaultName={file ? `${file.name.replace(/\.[^/.]+$/, '')}_split.pdf` : 'split_document.pdf'}
                    placeholder="split_document.pdf"
                    onResetDefault={() =>
                      setCustomFilename(file ? `${file.name.replace(/\.[^/.]+$/, '')}_split.pdf` : 'split_document.pdf')
                    }
                  />

                  {/* Live Forecast Pill */}
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <span className="flex items-center gap-1.5 text-blue-600 dark:text-blue-400">
                        <Info className="w-3.5 h-3.5" />
                        <span>Output Forecast</span>
                      </span>
                      <span className="font-bold font-mono text-slate-900 dark:text-white">
                        {outputForecast.count} {outputForecast.count === 1 ? 'Output File' : 'Output Files'}
                      </span>
                    </div>
                    <div className="max-h-24 overflow-y-auto space-y-1 pr-1">
                      {outputForecast.items.map((item, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between text-[11px] p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700 font-mono"
                        >
                          <span className="truncate text-slate-800 dark:text-slate-200 max-w-[190px]">{item.filename}</span>
                          <span className="text-slate-500 dark:text-slate-400 font-sans font-medium">{item.range}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Error Banner */}
                  {error && (
                    <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 font-medium flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 flex-shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}

                  {/* Split Action Button */}
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={handleExecuteSplit}
                    className={`w-full px-5 py-3.5 sm:py-4 text-base font-black flex items-center justify-center gap-3 rounded-2xl shadow-lg transition-all overflow-hidden ${isProcessing
                        ? 'bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-400 cursor-not-allowed'
                        : !file
                          ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-500/25 cursor-pointer'
                          : 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-500/25 hover:shadow-blue-500/40 hover:scale-[1.01] cursor-pointer'
                      }`}
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin shrink-0" />
                        <span>Splitting PDF ({processProgress}%)...</span>
                      </>
                    ) : !file ? (
                      <>
                        <Upload className="w-5 h-5 shrink-0" />
                        <span>Select PDF to Split</span>
                      </>
                    ) : (
                      <>
                        <span className="inline-flex items-center gap-2.5 min-w-0">
                          <Scissors className="w-5 h-5 shrink-0" />
                          <span className="truncate">
                            {splitMode === 'extract'
                              ? `Extract ${selectedPages.size} ${selectedPages.size === 1 ? 'Page' : 'Pages'}`
                              : `Split into ${outputForecast.count} ${outputForecast.count === 1 ? 'PDF' : 'PDFs'}`}
                          </span>
                        </span>
                        <span className="hidden sm:inline-flex items-center shrink-0 ml-auto text-[10px] uppercase font-mono px-2.5 py-1 rounded-lg font-bold bg-white/20 text-white border border-white/15">
                          Enter ↵
                        </span>
                      </>
                    )}
                  </button>
                </div>

                {/* 3. Result Section (after split) */}
                {results && (
                  <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-3 pt-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        <span>Ready ({results.length} Files)</span>
                      </span>
                      {!gate.isSubscriptionLocked && (
                        <button
                          type="button"
                          onClick={handleDownloadAll}
                          className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer shadow-2xs"
                        >
                          <Download className="w-3 h-3" />
                          <span>Download All</span>
                        </button>
                      )}
                    </div>

                    <SubscriptionDownloadGate gate={gate} actionLabel="downloading split PDF files">
                      <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                        {results.map((part) => (
                          <div
                            key={part.part}
                            className="flex items-center justify-between p-2 rounded-xl bg-white dark:bg-slate-800 border border-emerald-100 dark:border-slate-700 text-xs shadow-2xs"
                          >
                            <span className="truncate text-slate-800 dark:text-slate-200 font-mono text-[11px] max-w-[170px]" title={part.filename}>
                              {part.filename}
                            </span>
                            {part.localResult ? (
                              <button
                                type="button"
                                onClick={() => downloadLocalPDF(part.localResult!)}
                                className="text-blue-600 dark:text-blue-400 hover:underline font-bold text-xs flex items-center gap-1 cursor-pointer"
                              >
                                <Download className="w-3 h-3" />
                                <span>Download</span>
                              </button>
                            ) : part.download_url ? (
                              <button
                                type="button"
                                onClick={() => downloadFile(part.download_url!, part.filename)}
                                className="text-blue-600 dark:text-blue-400 hover:underline font-bold text-xs flex items-center gap-1 cursor-pointer"
                              >
                                <Download className="w-3 h-3" />
                                <span>Download</span>
                              </button>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    </SubscriptionDownloadGate>
                    <SubscriptionRequiredModal
                      isOpen={showUpgradeModal}
                      onClose={() => setShowUpgradeModal(false)}
                      gate={gate}
                      actionLabel="downloading split PDF files"
                    />
                  </div>
                )}

                {/* 4. Trust Badges Footer (Exact match with user screenshot) */}
                <div className="flex items-center justify-between text-xs text-slate-400 dark:text-slate-500 border-t border-slate-100 dark:border-slate-800 pt-3">
                  <span className="flex items-center gap-1.5 font-medium">
                    <Lock className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                    <span>256-bit SSL</span>
                  </span>
                  <span className="flex items-center gap-1.5 font-medium text-emerald-600/90 dark:text-emerald-400">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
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
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl max-w-lg w-full max-h-[85vh] flex flex-col border border-slate-200 dark:border-slate-800 overflow-hidden animate-in fade-in zoom-in-95 duration-150 my-auto">
            {/* Modal Header */}
            <div className="p-3.5 sm:p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between flex-shrink-0 bg-white dark:bg-slate-900">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-bold text-slate-900 dark:text-white text-sm whitespace-nowrap">
                  Page {inspectModalPage} of {totalPages}
                </span>
                <span className="text-xs text-slate-400 font-mono truncate max-w-[200px]" title={file?.name}>
                  ({file?.name})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setInspectModalPage(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                title="Close (Esc)"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Content - Fully Centered & Max 48vh so it never overflows viewport */}
            <div className="p-3.5 sm:p-4 bg-slate-100/70 dark:bg-slate-950 flex items-center justify-center flex-1 min-h-0 overflow-auto">
              {pagePreviews.find((p) => p.page_number === inspectModalPage)?.image_data &&
                !failedImages.has(inspectModalPage) ? (
                <img
                  src={resolveImageSrc(pagePreviews.find((p) => p.page_number === inspectModalPage)?.image_data)}
                  alt={`Page ${inspectModalPage}`}
                  className="max-h-[48vh] max-w-full object-contain rounded-lg shadow-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 select-none"
                />
              ) : docBlobUrl ? (
                <iframe
                  src={`${docBlobUrl}#page=${inspectModalPage}&toolbar=0`}
                  title={`Page ${inspectModalPage}`}
                  className="w-full h-[320px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              ) : (
                <div className="text-center p-6 text-slate-500 dark:text-slate-400">
                  <FileText className="w-10 h-10 mx-auto mb-2 text-slate-400" />
                  <p className="font-bold text-sm text-slate-900 dark:text-white">Page {inspectModalPage}</p>
                </div>
              )}
            </div>

            {/* Modal Footer Controls */}
            <div className="p-3 sm:p-3.5 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between flex-shrink-0">
              <button
                type="button"
                disabled={inspectModalPage <= 1}
                onClick={() => setInspectModalPage((prev) => (prev ? Math.max(1, prev - 1) : 1))}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Previous
              </button>

              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {splitMode === 'chunk' && (
                  <>Part {Math.floor((inspectModalPage - 1) / Math.max(1, pagesPerSplit)) + 1}</>
                )}
                {splitMode === 'extract' && (
                  <button
                    type="button"
                    onClick={() => togglePageSelection(inspectModalPage)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${selectedPages.has(inspectModalPage)
                        ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 hover:bg-rose-100'
                        : 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 hover:bg-blue-100'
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
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer"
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
