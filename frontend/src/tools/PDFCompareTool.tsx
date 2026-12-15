// ConvertXAI — PDF Compare Studio
// Side-by-side diff viewer: two PDFs, text extraction + diff via backend
import React, { useState, useRef, useCallback, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  Upload, X, ZoomIn, ZoomOut, ChevronLeft, ChevronRight, Download,
  RefreshCw, Search, FileText, Layers, GitCompare, CheckCircle2,
  Minus, Plus, Link2, Link2Off, ScanSearch,
} from 'lucide-react';
import apiClient from '@/api/client';
import toast from 'react-hot-toast';
import BackToToolsButton from '@/components/BackToToolsButton';
import { GuestModeBanner } from './common/GuestModeBanner';
import { useDropzone } from 'react-dropzone';
import { SubscriptionRequiredModal } from '@/components/SubscriptionDownloadGate';
import { useToolSubscriptionGate } from '@/hooks/useToolSubscriptionGate';
import { useToolKeyboardAndPaste } from '@/hooks/useToolKeyboardAndPaste';

// ── Types ─────────────────────────────────────────────────────────────────────
interface PageData {
  page_number: number;
  width: number;
  height: number;
  image_data: string;
  text: string;
}

interface DiffChange {
  page: number;
  type: 'added' | 'removed' | 'changed';
  original: string;
  revised: string;
}

interface CompareResult {
  pages_a: PageData[];
  pages_b: PageData[];
  changes: DiffChange[];
  total_changes: number;
  added: number;
  removed: number;
  changed: number;
}

// ── Sub-components ─────────────────────────────────────────────────────────────
const FileDrop: React.FC<{
  label: string;
  side: 'A' | 'B';
  file: File | null;
  onFile: (f: File) => void;
  onClear: () => void;
  accent: string;
  accentBg: string;
  accentBorder: string;
}> = ({ label, side, file, onFile, onClear, accent, accentBg, accentBorder }) => {
  const onDrop = useCallback(
    (accepted: File[]) => {
      const pdf = accepted.find((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
      if (pdf) onFile(pdf);
      else toast.error('Please select a valid PDF file.');
    },
    [onFile]
  );
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'application/pdf': ['.pdf'] },
    maxFiles: 1,
    multiple: false,
  });

  if (file) {
    return (
      <div className={`flex items-center gap-3 p-4 rounded-2xl border ${accentBorder} ${accentBg} shadow-sm`}>
        <div className={`w-10 h-10 rounded-xl ${accentBg} border ${accentBorder} flex items-center justify-center shrink-0`}>
          <FileText className={`w-5 h-5 ${accent}`} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[11px] font-bold text-slate-500 uppercase tracking-widest mb-0.5">PDF {side}</p>
          <p className="text-sm font-bold text-slate-900 truncate">{file.name}</p>
          <p className="text-[11px] text-slate-400">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
        </div>
        <button
          onClick={onClear}
          className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/60 border border-slate-200 dark:border-slate-700 hover:border-red-200 dark:hover:border-red-800 text-slate-400 hover:text-red-500 flex items-center justify-center transition-all cursor-pointer"
          title="Remove file"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <div
      {...getRootProps()}
      className={`relative rounded-2xl border-2 border-dashed p-6 text-center cursor-pointer transition-all duration-200 min-h-[120px] flex flex-col items-center justify-center gap-2 ${isDragActive
        ? `${accentBorder} ${accentBg} scale-[1.01]`
        : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:border-brand-400 dark:hover:border-brand-500 hover:bg-white dark:hover:bg-slate-800'
        }`}
    >
      <input {...getInputProps()} />
      <div className={`w-11 h-11 rounded-2xl ${accentBg} border ${accentBorder} flex items-center justify-center`}>
        <Upload className={`w-5 h-5 ${accent}`} />
      </div>
      <div>
        <p className="text-sm font-bold text-slate-700 dark:text-slate-200">{isDragActive ? 'Drop PDF here' : `Upload PDF ${side}`}</p>
        <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">{label}</p>
      </div>
    </div>
  );
};

const ChangeBadge: React.FC<{ type: DiffChange['type'] }> = ({ type }) => {
  const styles: Record<string, string> = {
    added: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    removed: 'bg-red-50 text-red-700 border-red-200',
    changed: 'bg-amber-50 text-amber-700 border-amber-200',
  };
  const icons: Record<string, React.ReactNode> = {
    added: <Plus className="w-3 h-3" />,
    removed: <Minus className="w-3 h-3" />,
    changed: <GitCompare className="w-3 h-3" />,
  };
  return (
    <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-lg border uppercase tracking-wider ${styles[type]}`}>
      {icons[type]} {type}
    </span>
  );
};

// ── Main ───────────────────────────────────────────────────────────────────────
export const PDFCompareTool: React.FC = () => {
  const [fileA, setFileA] = useState<File | null>(null);
  const [fileB, setFileB] = useState<File | null>(null);
  const [result, setResult] = useState<CompareResult | null>(null);
  const [isComparing, setIsComparing] = useState(false);

  // Scroll to comparison result at top when completed, preventing footer clamping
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
  const [currentPage, setCurrentPage] = useState(1);
  const [zoom, setZoom] = useState(1.0);
  const [scrollSync, setScrollSync] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'added' | 'removed' | 'changed'>('all');
  const [selectedChange, setSelectedChange] = useState<number | null>(null);

  const scrollARef = useRef<HTMLDivElement>(null);
  const scrollBRef = useRef<HTMLDivElement>(null);
  const syncingRef = useRef(false);

  const handleScrollA = useCallback(() => {
    if (!scrollSync || syncingRef.current || !scrollBRef.current || !scrollARef.current) return;
    syncingRef.current = true;
    const r = scrollARef.current;
    const ratio = r.scrollTop / ((r.scrollHeight - r.clientHeight) || 1);
    scrollBRef.current.scrollTop = ratio * (scrollBRef.current.scrollHeight - scrollBRef.current.clientHeight);
    requestAnimationFrame(() => { syncingRef.current = false; });
  }, [scrollSync]);

  const handleScrollB = useCallback(() => {
    if (!scrollSync || syncingRef.current || !scrollARef.current || !scrollBRef.current) return;
    syncingRef.current = true;
    const r = scrollBRef.current;
    const ratio = r!.scrollTop / ((r!.scrollHeight - r!.clientHeight) || 1);
    scrollARef.current.scrollTop = ratio * (scrollARef.current.scrollHeight - scrollARef.current.clientHeight);
    requestAnimationFrame(() => { syncingRef.current = false; });
  }, [scrollSync]);

  const handleCompare = async () => {
    if (!fileA || !fileB) { toast.error('Please upload both PDFs first.'); return; }
    setIsComparing(true);
    setResult(null);
    setCurrentPage(1);
    setSelectedChange(null);
    try {
      const fd = new FormData();
      fd.append('file_a', fileA);
      fd.append('file_b', fileB);
      fd.append('dpi', '120');
      const { data } = await apiClient.post('/pdf/compare', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      setResult(data);
      if (data.total_changes === 0) toast.success('The two PDFs are identical — no differences found!');
      else toast.success(`Found ${data.total_changes} change(s) between the documents.`);
    } catch (err: any) {
      const detail = err?.response?.data?.detail || err?.message || 'Comparison failed.';
      toast.error(typeof detail === 'string' ? detail : 'Comparison failed.');
    } finally {
      setIsComparing(false);
    }
  };

  const gate = useToolSubscriptionGate('pdf-compare', 'Compare PDF');
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);

  useToolKeyboardAndPaste({
    acceptExtensions: ['pdf'],
    multiple: true,
    onPasteFiles: (pasted) => {
      if (pasted.length >= 2) {
        setFileA(pasted[0]);
        setFileB(pasted[1]);
        setResult(null);
      } else if (!fileA) {
        setFileA(pasted[0]);
        setResult(null);
      } else {
        setFileB(pasted[0]);
        setResult(null);
      }
    },
    pasteToastLabel: 'Compare PDF',
    unsupportedPasteMessage: 'Only PDF files can be pasted into Compare PDF.',
    onSubmit: () => handleCompare(),
    canSubmit: Boolean(fileA && fileB && !isComparing && !result && !showUpgradeModal),
    onEscape: () => setResult(null),
    canEscape: Boolean(result),
    disabled: showUpgradeModal,
  });

  const handleDownloadReport = () => {
    if (!result) return;
    if (gate.isSubscriptionLocked) {
      setShowUpgradeModal(true);
      return;
    }
    const lines = [
      'ConvertXAI — PDF Comparison Report',
      '='.repeat(60),
      `Generated: ${new Date().toLocaleString()}`,
      `Document A: ${fileA?.name ?? 'Unknown'}`,
      `Document B: ${fileB?.name ?? 'Unknown'}`,
      '',
      `Total Changes: ${result.total_changes}  |  Added: ${result.added}  |  Removed: ${result.removed}  |  Changed: ${result.changed}`,
      '',
      '-'.repeat(60),
    ];
    result.changes.forEach((c, i) => {
      lines.push(`\n[${i + 1}] Page ${c.page} — ${c.type.toUpperCase()}`);
      if (c.type !== 'added') lines.push(`  Original: ${c.original}`);
      if (c.type !== 'removed') lines.push(`  Revised:  ${c.revised}`);
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'compare_report.txt'; a.click();
    URL.revokeObjectURL(url);
    toast.success('Report downloaded!');
  };

  const filteredChanges = (result?.changes ?? []).filter((c) => {
    const matchType = filterType === 'all' || c.type === filterType;
    const q = searchQuery.toLowerCase();
    const matchSearch = !q || c.original.toLowerCase().includes(q) || c.revised.toLowerCase().includes(q);
    return matchType && matchSearch;
  });

  const totalPages = Math.max(result?.pages_a?.length ?? 0, result?.pages_b?.length ?? 0);
  const pageA = result?.pages_a?.find((p) => p.page_number === currentPage);
  const pageB = result?.pages_b?.find((p) => p.page_number === currentPage);
  const changesOnPage = (result?.changes ?? []).filter((c) => c.page === currentPage);

  // Sync browser back button so hitting back in Diff Studio returns to Upload Screen
  React.useEffect(() => {
    if (!result) return;

    window.history.pushState({ diffView: true }, '');

    const handlePopState = () => {
      setResult(null);
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [result]);

  const handleExitDiff = () => {
    setResult(null);
    if (window.history.state?.diffView) {
      window.history.back();
    }
    return true;
  };

  // ── Upload screen ────────────────────────────────────────────────────────────
  if (!result) {
    return (
      <div className="bg-transparent relative z-10 flex flex-col pt-[66px] sm:pt-[74px] pb-4 sm:pb-6 px-3 sm:px-4 text-slate-900 dark:text-slate-100">
        <div className="max-w-5xl mx-auto w-full">
          <div className="mb-3">
            <BackToToolsButton
              defaultCategory="pdf"
              label="Back to PDF Tools"
              className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 px-3 py-1.5 rounded-xl border border-slate-200/90 dark:border-slate-700 shadow-sm inline-flex items-center gap-1.5 transition"
            />
          </div>

          <GuestModeBanner className="mb-4" />

          {/* Hero */}
          <div className="text-center mb-6">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-brand-50 to-indigo-50 dark:from-brand-950/60 dark:to-indigo-950/40 border border-brand-200/60 dark:border-brand-800/60 flex items-center justify-center mx-auto mb-4 shadow-sm">
              <GitCompare className="w-8 h-8 text-brand-600 dark:text-brand-400" />
            </div>
            <h1 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight mb-2">Compare PDF</h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm sm:text-base max-w-lg mx-auto leading-relaxed">
              Upload two PDF documents to get a side-by-side view with a full change report highlighting every added, removed, and modified line.
            </p>
          </div>

          {/* Upload cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 space-y-4">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-brand-600 text-white text-xs font-black flex items-center justify-center">A</span>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Original Document</h2>
              </div>
              <FileDrop
                label="The base PDF to compare from"
                side="A" file={fileA} onFile={setFileA} onClear={() => setFileA(null)}
                accent="text-brand-600 dark:text-brand-400" accentBg="bg-brand-50 dark:bg-brand-950/60" accentBorder="border-brand-200 dark:border-brand-800"
              />
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 space-y-4">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-indigo-600 text-white text-xs font-black flex items-center justify-center">B</span>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Revised Document</h2>
              </div>
              <FileDrop
                label="The updated PDF to compare against"
                side="B" file={fileB} onFile={setFileB} onClear={() => setFileB(null)}
                accent="text-indigo-600 dark:text-indigo-400" accentBg="bg-indigo-50 dark:bg-indigo-950/60" accentBorder="border-indigo-200 dark:border-indigo-800"
              />
            </div>
          </div>

          {/* CTA */}
          <div className="text-center mb-10">
            <button
              onClick={handleCompare}
              disabled={!fileA || !fileB || isComparing}
              className="inline-flex items-center gap-3 px-10 py-4 rounded-2xl bg-gradient-to-r from-indigo-600 to-blue-600 text-white font-bold text-base shadow-lg shadow-indigo-500/25 hover:shadow-xl hover:scale-[1.02] active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed disabled:scale-100"
            >
              {isComparing ? (
                <><RefreshCw className="w-5 h-5 animate-spin" />Analysing differences…</>
              ) : (
                <><GitCompare className="w-5 h-5" />Compare Documents</>
              )}
            </button>
            {(!fileA || !fileB) && (
              <p className="text-xs text-slate-400 mt-3">Upload both PDFs above to enable comparison</p>
            )}
          </div>

          {/* Feature grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { icon: '📄', bg: 'bg-blue-50', color: 'text-blue-600', title: 'Side-by-Side View', desc: 'Both PDFs rendered synchronously next to each other with optional scroll-lock.' },
              { icon: '🔍', bg: 'bg-indigo-50', color: 'text-indigo-600', title: 'Text Diff Engine', desc: 'Line-by-line text comparison detects every added, removed, and changed passage.' },
              { icon: '📋', bg: 'bg-violet-50', color: 'text-violet-600', title: 'Change Report', desc: 'Full searchable report of every difference, filterable by type and page.' },
              { icon: '⬇️', bg: 'bg-emerald-50', color: 'text-emerald-600', title: 'Export Report', desc: 'Download the full comparison report as a plain .txt file to share or archive.' },
            ].map((f) => (
              <div key={f.title} className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-2">
                <div className="flex items-center gap-2">
                  <span className={`w-8 h-8 rounded-xl ${f.bg} flex items-center justify-center text-base`}>{f.icon}</span>
                  <p className={`text-xs font-bold ${f.color}`}>{f.title}</p>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ── Compare Studio ────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col pt-16">

      {/* Top Bar */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 flex items-center gap-2 flex-wrap">
        <BackToToolsButton
          defaultCategory="pdf"
          label="Back to Comparison Setup"
          title="Return to document selection and upload"
          onBack={handleExitDiff}
          className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1.5 transition cursor-pointer"
        />

        {/* File labels */}
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <span className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-brand-50 dark:bg-brand-950/60 border border-brand-200 dark:border-brand-800 text-xs font-bold text-brand-700 dark:text-brand-300 max-w-[200px] truncate">
            <span className="shrink-0 w-4 h-4 rounded-md bg-brand-600 text-white flex items-center justify-center text-[9px] font-black">A</span>
            <span className="truncate">{fileA?.name}</span>
          </span>
          <GitCompare className="w-4 h-4 text-slate-400 shrink-0" />
          <span className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-xs font-bold text-indigo-700 dark:text-indigo-300 max-w-[200px] truncate">
            <span className="shrink-0 w-4 h-4 rounded-md bg-indigo-600 text-white flex items-center justify-center text-[9px] font-black">B</span>
            <span className="truncate">{fileB?.name}</span>
          </span>
        </div>

        {/* Stats */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
            <Layers className="w-3 h-3" />{result.total_changes} changes
          </span>
          {result.added > 0 && (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300">
              <Plus className="w-3 h-3" />{result.added}
            </span>
          )}
          {result.removed > 0 && (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400">
              <Minus className="w-3 h-3" />{result.removed}
            </span>
          )}
          {result.changed > 0 && (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300">
              <GitCompare className="w-3 h-3" />{result.changed}
            </span>
          )}
        </div>

        {/* Controls */}
        <div className="flex items-center gap-2 ml-auto">
          <button
            onClick={() => setScrollSync((s) => !s)}
            className={`flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl border transition-all ${scrollSync ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-500 border-slate-200 hover:border-slate-300'}`}
          >
            {scrollSync ? <Link2 className="w-3.5 h-3.5" /> : <Link2Off className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">Sync</span>
          </button>

          <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl px-1.5 py-1">
            <button onClick={() => setZoom((z) => Math.max(0.4, +(z - 0.1).toFixed(1)))} className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 transition">
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-xs font-bold text-slate-700 w-9 text-center">{Math.round(zoom * 100)}%</span>
            <button onClick={() => setZoom((z) => Math.min(2.5, +(z + 0.1).toFixed(1)))} className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 transition">
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl px-1.5 py-1">
              <button onClick={() => setCurrentPage((p) => Math.max(1, p - 1))} disabled={currentPage === 1} className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 transition disabled:opacity-40">
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="text-xs font-bold text-slate-700 px-1">{currentPage}/{totalPages}</span>
              <button onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 transition disabled:opacity-40">
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <button
            onClick={() => { setResult(null); setFileA(null); setFileB(null); }}
            className="flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-slate-900 hover:border-slate-300 transition"
          >
            <RefreshCw className="w-3.5 h-3.5" /><span className="hidden sm:inline">New</span>
          </button>
        </div>
      </div>

      {/* Studio Layout */}
      <div className="flex flex-1 overflow-hidden" style={{ height: 'calc(100vh - 112px)' }}>

        {/* PDF A */}
        <div className="flex-1 flex flex-col border-r border-slate-300 min-w-0">
          <div className="bg-blue-600 text-white flex items-center gap-2 px-4 py-2 text-xs font-bold shrink-0">
            <span className="w-5 h-5 rounded-md bg-white/20 flex items-center justify-center text-[10px] font-black">A</span>
            <span className="truncate">{fileA?.name ?? 'Original'}</span>
            {changesOnPage.length > 0 && (
              <span className="ml-auto bg-white/20 px-2 py-0.5 rounded-lg text-[10px]">
                {changesOnPage.length} diff{changesOnPage.length !== 1 ? 's' : ''} here
              </span>
            )}
          </div>
          <div ref={scrollARef} onScroll={handleScrollA} className="flex-1 overflow-auto p-4 flex flex-col items-center gap-4 bg-slate-200">
            {pageA ? (
              <div
                className="shadow-xl rounded-lg overflow-hidden border border-slate-300 bg-white relative"
                style={{ transform: `scale(${zoom})`, transformOrigin: 'top center' }}
              >
                <img src={pageA.image_data} alt={`PDF A page ${currentPage}`} className="block max-w-full" draggable={false} />
                {changesOnPage.some((c) => c.type === 'removed' || c.type === 'changed') && (
                  <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-red-400/70 pointer-events-none" />
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-64 text-slate-400 gap-2">
                <FileText className="w-10 h-10 opacity-30" />
                <p className="text-sm font-medium">No page data</p>
              </div>
            )}
          </div>
        </div>

        {/* PDF B */}
        <div className="flex-1 flex flex-col border-r border-slate-300 min-w-0">
          <div className="bg-violet-600 text-white flex items-center gap-2 px-4 py-2 text-xs font-bold shrink-0">
            <span className="w-5 h-5 rounded-md bg-white/20 flex items-center justify-center text-[10px] font-black">B</span>
            <span className="truncate">{fileB?.name ?? 'Revised'}</span>
            {changesOnPage.length > 0 && (
              <span className="ml-auto bg-white/20 px-2 py-0.5 rounded-lg text-[10px]">
                {changesOnPage.length} diff{changesOnPage.length !== 1 ? 's' : ''} here
              </span>
            )}
          </div>
          <div ref={scrollBRef} onScroll={handleScrollB} className="flex-1 overflow-auto p-4 flex flex-col items-center gap-4 bg-slate-200">
            {pageB ? (
              <div
                className="shadow-xl rounded-lg overflow-hidden border border-slate-300 bg-white relative"
                style={{ transform: `scale(${zoom})`, transformOrigin: 'top center' }}
              >
                <img src={pageB.image_data} alt={`PDF B page ${currentPage}`} className="block max-w-full" draggable={false} />
                {changesOnPage.some((c) => c.type === 'added' || c.type === 'changed') && (
                  <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-emerald-400/70 pointer-events-none" />
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-64 text-slate-400 gap-2">
                <FileText className="w-10 h-10 opacity-30" />
                <p className="text-sm font-medium">No page data</p>
              </div>
            )}
          </div>
        </div>

        {/* Change Report Panel */}
        <div className="w-80 xl:w-96 shrink-0 bg-white border-l border-slate-200 flex flex-col">
          {/* Header */}
          <div className="px-4 py-3 border-b border-slate-100 space-y-2 shrink-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ScanSearch className="w-4 h-4 text-indigo-600" />
                <h2 className="text-sm font-bold text-slate-900">Change Report</h2>
                <span className="text-[11px] font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-lg border border-indigo-100">{result.total_changes}</span>
              </div>
              <button
                onClick={handleDownloadReport}
                className="flex items-center gap-1.5 text-[11px] font-bold px-3 py-1.5 rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 transition shadow-sm cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{gate.isSubscriptionLocked ? 'Export (Upgrade)' : 'Export'}</span>
              </button>
            </div>

            {gate.isSubscriptionLocked && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900 flex items-center justify-between gap-2">
                <span className="font-semibold">Upgrade required to export your comparison report.</span>
                <button
                  type="button"
                  onClick={() => setShowUpgradeModal(true)}
                  className="font-bold text-amber-800 underline hover:text-amber-950 shrink-0 cursor-pointer"
                >
                  Upgrade
                </button>
              </div>
            )}

            {/* Search */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search text changes…"
                className="w-full pl-8 pr-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 transition"
              />
            </div>

            {/* Filter tabs */}
            <div className="flex gap-1">
              {(['all', 'added', 'removed', 'changed'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setFilterType(t)}
                  className={`flex-1 text-[10px] font-bold py-1.5 rounded-lg capitalize transition-all ${filterType === t
                    ? t === 'added' ? 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                      : t === 'removed' ? 'bg-red-100 text-red-700 border border-red-200'
                        : t === 'changed' ? 'bg-amber-100 text-amber-700 border border-amber-200'
                          : 'bg-indigo-100 text-indigo-700 border border-indigo-200'
                    : 'bg-slate-50 text-slate-500 border border-transparent hover:bg-slate-100'
                    }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {/* Change list */}
          <div className="flex-1 overflow-y-auto">
            {result.total_changes === 0 ? (
              <div className="flex flex-col items-center justify-center h-full gap-3 px-6 text-center">
                <CheckCircle2 className="w-12 h-12 text-emerald-400" />
                <p className="text-sm font-bold text-slate-800">Documents are identical</p>
                <p className="text-xs text-slate-400 leading-relaxed">No text differences were found between the two PDFs.</p>
              </div>
            ) : filteredChanges.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-48 gap-2 px-6 text-center">
                <Search className="w-8 h-8 text-slate-300" />
                <p className="text-xs text-slate-500">No changes match your filter</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredChanges.map((change, i) => (
                  <motion.button
                    key={i}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.02 }}
                    onClick={() => { setSelectedChange(selectedChange === i ? null : i); setCurrentPage(change.page); }}
                    className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors ${selectedChange === i ? 'bg-indigo-50/60' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <ChangeBadge type={change.type} />
                      <span className="text-[10px] text-slate-400 font-medium shrink-0">Pg {change.page}</span>
                    </div>
                    {(change.type === 'removed' || change.type === 'changed') && (
                      <div className="text-[11px] leading-relaxed rounded-lg bg-red-50 border border-red-100 px-2 py-1.5 mb-1 font-mono text-red-700 line-through break-words">
                        {change.original.length > 120 ? change.original.slice(0, 120) + '…' : change.original}
                      </div>
                    )}
                    {(change.type === 'added' || change.type === 'changed') && (
                      <div className="text-[11px] leading-relaxed rounded-lg bg-emerald-50 border border-emerald-100 px-2 py-1.5 font-mono text-emerald-700 break-words">
                        {change.revised.length > 120 ? change.revised.slice(0, 120) + '…' : change.revised}
                      </div>
                    )}
                  </motion.button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
      <SubscriptionRequiredModal
        isOpen={showUpgradeModal}
        onClose={() => setShowUpgradeModal(false)}
        gate={gate}
        actionLabel="exporting the PDF comparison report"
      />
    </div>
  );
};

export default PDFCompareTool;
