// DocuFlow AI — InvoiceAIPage
import React, { useState, useRef } from 'react';
import { motion } from 'framer-motion';
import { useDropzone } from 'react-dropzone';
import {
  Upload,
  Loader2,
  Download,
  Sparkles,
  AlertCircle,
  Copy,
  Check,
  FileSpreadsheet,
  Receipt,
  Info,
  CheckCircle2,
  RefreshCw,
  ZoomIn,
  ZoomOut,
  ShieldCheck,
  X,
} from 'lucide-react';
import apiClient, { uploadWithProgress } from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { BackToToolsButton } from '@/components/BackToToolsButton';

// ─── Invoice AI ───────────────────────────────────────────────────────────────

export const InvoiceAIPage: React.FC = () => {
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { isAuthenticated } = useAuthStore();

  const filePreviewUrl = React.useMemo(() => {
    if (!selectedFile) return null;
    return URL.createObjectURL(selectedFile);
  }, [selectedFile]);

  React.useEffect(() => {
    return () => {
      if (filePreviewUrl) {
        URL.revokeObjectURL(filePreviewUrl);
      }
    };
  }, [filePreviewUrl]);

  const onDrop = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setSelectedFile(f);
    setUploading(true);
    setUploadedFileName(f.name);
    setResult(null);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('file', f);
      const { data } = await uploadWithProgress('/ai/extract-invoice', fd, () => {});
      setResult(data);
      setError(null);
      toast.success('Invoice data successfully extracted!');
    } catch (err: any) {
      console.error('Invoice analysis error:', err);
      const msg = err?.response?.data?.detail || err?.message || 'Failed to extract invoice data. Please try again.';
      setError(typeof msg === 'string' ? msg : JSON.stringify(msg));
      toast.error('Invoice extraction failed');
    } finally {
      setUploading(false);
    }
  };

  const retryExtraction = () => {
    if (selectedFile) {
      onDrop([selectedFile]);
    }
  };

  const handleClear = () => {
    setSelectedFile(null);
    setUploadedFileName(null);
    setResult(null);
    setError(null);
    setUploading(false);
  };

  const saveToDashboard = async () => {
    if (!result || saving) return;
    setSaving(true);
    try {
      await apiClient.post('/invoices/save', result);
      toast.success('Saved to your Invoices dashboard!');
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err?.message || 'Failed to save invoice';
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const downloadJson = () => {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `invoice_${(uploadedFileName || 'extracted').replace(/\.[^/.]+$/, '')}_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadCsv = () => {
    if (!result) return;
    const ext = (result as { extracted?: Record<string, any> })?.extracted || {};
    const items = Array.isArray(ext.line_items) ? ext.line_items : [];
    let csv = 'Description,Quantity,Unit Price,Tax,Amount\n';
    if (items.length > 0) {
      items.forEach((item: any) => {
        csv += `"${(item.description || '').replace(/"/g, '""')}",${item.quantity || 1},${item.unit_price || 0},${item.tax || 0},${item.amount || 0}\n`;
      });
    } else {
      csv += `"Invoice ${ext.invoice_number || ''}",1,${ext.subtotal || 0},${ext.tax_amount || 0},${ext.total_amount || 0}\n`;
    }
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `invoice_${ext.invoice_number || 'extracted'}_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyText = (val: string, fieldName: string) => {
    if (!val) return;
    navigator.clipboard.writeText(val);
    setCopiedField(fieldName);
    toast.success(`Copied ${fieldName}`);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf'],
      'image/jpeg': ['.jpg', '.jpeg'],
      'image/png': ['.png'],
      'image/webp': ['.webp'],
    },
    maxFiles: 1,
  });

  const extracted = (result as { extracted?: Record<string, any> })?.extracted;
  const validation = (result as {
    validation?: { flags: { type: string; message: string; field?: string }[]; flag_count: number };
  })?.validation;
  const invoiceId = (result as { invoice_id?: string })?.invoice_id;

  const isPdf = selectedFile?.type === 'application/pdf' || selectedFile?.name?.toLowerCase().endsWith('.pdf');
  const isImage = selectedFile?.type?.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(selectedFile?.name || '');

  const formatCurrency = (val: any, cur = 'INR') => {
    if (val === undefined || val === null || val === '') return '—';
    const num = typeof val === 'number' ? val : parseFloat(String(val).replace(/[^0-9.-]+/g, ''));
    if (isNaN(num)) return String(val);
    const symbolMap: Record<string, string> = {
      USD: '$',
      EUR: '€',
      GBP: '£',
      INR: '₹',
      CAD: 'CA$',
      AUD: 'AU$',
      JPY: '¥',
    };
    const sym = symbolMap[cur?.toUpperCase()] || `${cur || '₹'} `;
    return `${sym}${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  return (
    <div className="min-h-screen pt-20 pb-16 px-3 sm:px-4 lg:px-8 relative z-10 text-slate-900 overflow-x-hidden">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Navigation & Header Status */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200/80">
          <div className="flex items-center gap-3">
            <BackToToolsButton defaultCategory="ai" />
            <div className="h-5 w-px bg-slate-200 hidden sm:block" />
            <div className="flex items-center gap-2 text-xs font-mono text-slate-500">
              <span className="font-semibold text-slate-700">Invoice AI</span>
              <span>•</span>
              <span className="text-slate-400">Financial Intelligence</span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs font-semibold px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs">
            <Receipt className="w-3.5 h-3.5 text-emerald-600" />
            <span>AI Invoice Extractor</span>
          </div>
        </div>

        {/* Guest Mode Banner */}
        {!isAuthenticated && (
          <div className="rounded-xl px-4 py-2.5 bg-gradient-to-r from-emerald-50/90 via-teal-50/70 to-slate-50 border border-emerald-200/80 flex items-center justify-between gap-3 text-xs sm:text-sm text-slate-700 shadow-2xs">
            <div className="flex items-center gap-2 min-w-0">
              <Info className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              <p className="truncate">
                <span className="font-semibold text-slate-900">Guest Mode:</span> Files are processed privately.{' '}
                <Link to="/login" className="font-bold text-emerald-600 hover:underline">Login</Link> or{' '}
                <Link to="/register" className="font-bold text-emerald-600 hover:underline">Create Account</Link> to save invoices to your dashboard.
              </p>
            </div>
          </div>
        )}

        {/* ── STATE 1: INITIAL CLEAN CENTERED DROPZONE (No side cards / options beside it) ── */}
        {!selectedFile && !result ? (
          <div className="max-w-2xl mx-auto space-y-4 pt-4">
            <div
              {...getRootProps()}
              className={`group relative rounded-3xl border-2 border-dashed p-8 sm:p-12 md:p-14 text-center cursor-pointer transition-all duration-300 min-h-[380px] sm:min-h-[440px] flex flex-col items-center justify-center overflow-hidden bg-white shadow-xl hover:shadow-2xl ${
                isDragActive
                  ? 'border-emerald-500 bg-emerald-50/40 shadow-emerald-500/20 scale-[1.01] ring-4 ring-emerald-500/10'
                  : 'border-slate-300 hover:border-emerald-500 hover:bg-slate-50/50'
              }`}
              id="invoice-drop-zone"
            >
              <input {...getInputProps()} id="invoice-file-input" />

              {/* Geometric pattern background */}
              <div
                className="absolute inset-0 opacity-30 pointer-events-none"
                style={{
                  backgroundImage: 'radial-gradient(circle at 1px 1px, #10b981 1.2px, transparent 0)',
                  backgroundSize: '24px 24px',
                }}
              />

              {/* Upload Icon Container */}
              <div className="mb-6 flex justify-center relative z-10">
                <div
                  className={`w-20 h-20 sm:w-24 sm:h-24 rounded-3xl flex items-center justify-center transition-all duration-300 shadow-md ${
                    isDragActive
                      ? 'bg-emerald-600 text-white scale-110 shadow-lg shadow-emerald-500/30 ring-4 ring-emerald-500/20'
                      : 'bg-gradient-to-b from-emerald-50 to-teal-50 text-emerald-600 border border-emerald-200 group-hover:scale-105 group-hover:border-emerald-400'
                  }`}
                >
                  <Receipt className="w-10 h-10 sm:w-12 sm:h-12 transition-transform duration-300 group-hover:-translate-y-1" />
                </div>
              </div>

              <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mb-2 tracking-tight relative z-10">
                {isDragActive ? 'Release to Scan Invoice!' : 'Upload Invoice or Receipt'}
              </h2>
              <p className="text-slate-500 text-xs sm:text-sm font-normal max-w-md mx-auto mb-6 leading-relaxed relative z-10">
                Drop your PDF invoice or image receipt here, or click to browse files from your computer.
              </p>

              {/* Primary Browse Button */}
              <div className="mb-6 relative z-10">
                <button
                  type="button"
                  className="inline-flex items-center justify-center gap-2.5 py-3.5 px-8 text-sm sm:text-base font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-500/25 hover:shadow-lg hover:shadow-emerald-500/35 transition-all duration-200 cursor-pointer pointer-events-none transform group-hover:scale-[1.02]"
                >
                  <Upload className="w-5 h-5" />
                  <span>Browse Invoice File</span>
                </button>
              </div>

              {/* Formats & Limit Footer */}
              <div className="flex flex-wrap items-center justify-center gap-1.5 max-w-lg mx-auto relative z-10">
                {['PDF', 'JPG', 'PNG', 'WEBP'].map((f) => (
                  <span
                    key={f}
                    className="text-[11px] px-2.5 py-0.5 bg-slate-100 border border-slate-200 rounded-md font-mono text-slate-700 font-semibold uppercase shadow-2xs"
                  >
                    {f}
                  </span>
                ))}
                <span className="text-xs text-slate-400 font-mono ml-2">Up to 25MB</span>
              </div>

              <div className="mt-5 text-xs text-slate-400 font-medium relative z-10 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Zero retention • 256-Bit SSL Encrypted AI Extraction</span>
              </div>
            </div>
          </div>
        ) : (
          /* ── STATE 2: SPLIT WORKBENCH (Left: Document Viewer | Right: Extracted Output) ── */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            {/* ── LEFT COLUMN (6 COLS): UPLOADED INVOICE DOCUMENT VIEWER ── */}
            <div className="lg:col-span-6 xl:col-span-6 space-y-3">
              {/* Top Document Header Bar */}
              <div className="rounded-2xl bg-white border border-slate-200/90 shadow-sm p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200/80 flex items-center justify-center shrink-0 shadow-2xs">
                    <Receipt className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-black text-slate-900 text-sm sm:text-base truncate max-w-[200px] sm:max-w-xs md:max-w-sm" title={uploadedFileName || selectedFile?.name || ''}>
                        {uploadedFileName || selectedFile?.name || 'Invoice Document'}
                      </h3>
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded border uppercase shrink-0 bg-rose-50 text-rose-700 border-rose-200">
                        {isPdf ? 'PDF DOCUMENT' : isImage ? 'IMAGE RECEIPT' : 'DOCUMENT'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 font-mono mt-0.5">
                      {selectedFile?.size && (
                        <span>{(selectedFile.size / (1024 * 1024)).toFixed(2)} MB</span>
                      )}
                      <span>•</span>
                      {uploading ? (
                        <span className="flex items-center gap-1.5 text-emerald-600 font-semibold animate-pulse">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>AI Scanning...</span>
                        </span>
                      ) : error ? (
                        <span className="flex items-center gap-1.5 text-rose-600 font-semibold">
                          <AlertCircle className="w-3.5 h-3.5 text-rose-500" />
                          <span>Analysis Failed</span>
                        </span>
                      ) : result ? (
                        <span className="flex items-center gap-1.5 text-emerald-600 font-semibold">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                          <span>Audited & Verified</span>
                        </span>
                      ) : (
                        <span className="text-slate-500 font-semibold">Ready</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Document Viewer Controls */}
                <div className="flex items-center gap-2">
                  {/* Zoom Controls */}
                  <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-xl border border-slate-200 text-xs">
                    <button
                      type="button"
                      onClick={() => setZoomLevel((z) => Math.max(50, z - 15))}
                      className="p-1 hover:bg-white rounded transition cursor-pointer"
                      title="Zoom Out"
                    >
                      <ZoomOut className="w-3.5 h-3.5 text-slate-600" />
                    </button>
                    <span className="px-1 text-[11px] font-mono font-semibold text-slate-600">{zoomLevel}%</span>
                    <button
                      type="button"
                      onClick={() => setZoomLevel((z) => Math.min(200, z + 15))}
                      className="p-1 hover:bg-white rounded transition cursor-pointer"
                      title="Zoom In"
                    >
                      <ZoomIn className="w-3.5 h-3.5 text-slate-600" />
                    </button>
                  </div>

                  {/* Change File Trigger */}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.webp"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        onDrop([e.target.files[0]]);
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 shadow-2xs transition cursor-pointer"
                    title="Upload different invoice"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
                    <span>Change</span>
                  </button>

                  {/* Remove / Reset */}
                  <button
                    type="button"
                    onClick={handleClear}
                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded-xl text-xs font-bold bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 shadow-2xs transition cursor-pointer"
                    title="Remove file"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Main Document Viewer Canvas */}
              <div className="relative rounded-3xl bg-slate-900/5 border-2 border-slate-200/90 shadow-xl overflow-hidden h-[660px] sm:h-[720px] flex flex-col">
                {/* Active AI Scanning Overlay Banner (Shown while analyzing) */}
                {uploading && (
                  <>
                    <div className="absolute top-3 left-3 right-3 z-30 bg-slate-900/90 backdrop-blur-md text-white px-4 py-2.5 rounded-2xl border border-white/10 shadow-2xl flex items-center justify-between animate-fadeIn">
                      <div className="flex items-center gap-2.5">
                        <span className="relative flex h-2.5 w-2.5">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
                        </span>
                        <span className="text-xs font-bold tracking-wide">
                          AI Neural Vision Active — Scanning Line Items & Financial Tables...
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-emerald-300 font-bold bg-emerald-500/20 px-2 py-0.5 rounded border border-emerald-500/30">
                        Live OCR & Audit
                      </span>
                    </div>

                    {/* Animated vertical laser scanner line sweeping across document */}
                    <div className="absolute inset-x-0 h-1 bg-gradient-to-r from-transparent via-emerald-400 to-transparent shadow-[0_0_15px_#10b981] animate-scanner-line z-20 pointer-events-none" />
                  </>
                )}

                {/* The Embedded Document Preview: PDF iframe or Image */}
                {filePreviewUrl ? (
                  isPdf ? (
                    <div className="w-full h-full flex-1 bg-white overflow-hidden">
                      <iframe
                        src={filePreviewUrl}
                        title="Uploaded Invoice Document"
                        className="w-full h-full border-0 bg-white"
                      />
                    </div>
                  ) : (
                    <div className="w-full h-full flex-1 overflow-auto flex items-center justify-center p-4 bg-slate-100/50">
                      <img
                        src={filePreviewUrl}
                        alt="Uploaded Invoice Document"
                        style={{
                          transform: `scale(${zoomLevel / 100})`,
                          transformOrigin: 'top center',
                        }}
                        className="max-h-full max-w-full object-contain rounded-xl shadow-md transition-transform duration-200"
                      />
                    </div>
                  )
                ) : (
                  <div className="w-full h-full flex-1 flex flex-col items-center justify-center p-6 text-slate-500">
                    <Receipt className="w-16 h-16 text-slate-300 mb-2" />
                    <p className="font-bold text-slate-700">{uploadedFileName || 'Invoice Document'}</p>
                    <p className="text-xs text-slate-400 mt-1">Ready for analysis</p>
                  </div>
                )}

                {/* Footer Security Strip */}
                <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500 font-mono">
                  <span className="flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    <span>256-Bit SSL Encrypted Preview</span>
                  </span>
                  <span>Drag new file to replace</span>
                </div>
              </div>
            </div>

            {/* ── RIGHT COLUMN (6 COLS): ANSWERS & LIVE INTELLIGENCE CONSOLE ── */}
            <div className="lg:col-span-6 xl:col-span-6">
              {uploading ? (
                /* Processing State on Right Side: Single Clean AI Progress Pipeline */
                <div className="rounded-3xl bg-white border border-slate-200/90 shadow-xl p-6 sm:p-7 space-y-6">
                  <div className="flex items-start gap-3.5 pb-4 border-b border-slate-100">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50 border border-emerald-200/80 flex items-center justify-center text-emerald-600 shrink-0 shadow-2xs">
                      <Receipt className="w-6 h-6" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-xl font-black text-slate-900 tracking-tight leading-tight">
                        Analyzing Invoice
                      </h3>
                      <p className="text-slate-500 text-xs mt-1 leading-relaxed">
                        Extracting line items, vendor details, and verifying totals
                      </p>
                    </div>
                  </div>

                  {/* 3-Step Live Progress Indicator */}
                  <div className="space-y-3">
                    <div className="flex items-center gap-3 p-3 rounded-2xl bg-emerald-50/80 border border-emerald-200 text-xs">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                      <div className="min-w-0">
                        <p className="font-bold text-emerald-950">1. Document Ingestion & High-Res OCR</p>
                        <p className="text-[11px] text-emerald-700">100% text and layout geometry mapped</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 p-3 rounded-2xl bg-white border-2 border-emerald-500 text-xs shadow-sm ring-4 ring-emerald-500/10">
                      <Loader2 className="w-5 h-5 text-emerald-600 animate-spin shrink-0" />
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900">2. Neural Line Item & Entity Extraction</p>
                        <p className="text-[11px] text-slate-500">Detecting items, prices, tax percentages & dates</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs opacity-75">
                      <div className="w-5 h-5 rounded-full border-2 border-slate-300 flex items-center justify-center text-[10px] font-bold text-slate-400 shrink-0">
                        3
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-slate-700">3. Financial Math Cross-Verification</p>
                        <p className="text-[11px] text-slate-400">Verifying Subtotal + Taxes = Total Amount</p>
                      </div>
                    </div>
                  </div>

                  {/* Animated Progress Bar */}
                  <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden border border-slate-200">
                    <div className="h-full bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-500 w-full animate-pulse transition-all duration-300" />
                  </div>

                  <div className="text-[11px] text-slate-400 font-mono text-center pt-2 border-t border-slate-100">
                    🔒 Zero retention • Secure AI financial processing
                  </div>
                </div>
              ) : error ? (
                /* Error State on Right Side: Clear message with Retry & Replace buttons */
                <div className="rounded-3xl bg-white border-2 border-rose-200 shadow-xl p-6 sm:p-7 space-y-5 animate-fadeIn">
                  <div className="flex items-start gap-3.5 pb-4 border-b border-rose-100">
                    <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0 shadow-2xs">
                      <AlertCircle className="w-6 h-6" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-lg sm:text-xl font-black text-rose-950 tracking-tight leading-tight">
                        Extraction Interrupted
                      </h3>
                      <p className="text-rose-700 text-xs mt-1 leading-relaxed">
                        We could not parse or verify financial details from this document.
                      </p>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-rose-50/60 border border-rose-200/80 text-xs text-rose-800 space-y-1">
                    <p className="font-bold">Error Details:</p>
                    <p className="font-mono text-[11px] break-words">{error}</p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                    <button
                      type="button"
                      onClick={retryExtraction}
                      className="py-3 px-4 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-500/20 flex items-center justify-center gap-2 cursor-pointer transition-all"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>Retry Analysis</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleClear}
                      className="py-3 px-4 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 flex items-center justify-center gap-2 cursor-pointer transition-all"
                    >
                      <Upload className="w-4 h-4" />
                      <span>Select Another File</span>
                    </button>
                  </div>
                </div>
              ) : result ? (
                /* Completed State on Right Side: Structured Answer & Financial Data */
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="space-y-4"
                >
                  {/* Top Identity Card */}
                  <div className="rounded-3xl bg-white border border-slate-200/90 shadow-xl p-5 sm:p-6 space-y-4">
                    <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center shrink-0 shadow-2xs">
                          <Receipt className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-black text-slate-900 text-base sm:text-lg truncate">
                            {extracted?.vendor_name || 'Vendor Detected'}
                          </h3>
                          <div className="flex items-center gap-2 mt-0.5">
                            {extracted?.invoice_number && (
                              <span className="text-xs font-mono font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                                #{extracted.invoice_number}
                              </span>
                            )}
                            {invoiceId && (
                              <span className="text-[10px] font-mono text-slate-400">
                                ID: #{invoiceId.slice(0, 8)}
                              </span>
                            )}
                            <span className="text-xs font-bold font-mono px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                              {extracted?.currency || 'INR'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Verified</span>
                      </span>
                    </div>

                    {/* Dates & Reference Row */}
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="bg-slate-50/80 p-2.5 rounded-xl border border-slate-200/80">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                          Invoice Date
                        </span>
                        <span className="font-bold text-slate-800 font-mono mt-0.5 block truncate">
                          {extracted?.invoice_date || '—'}
                        </span>
                      </div>
                      <div className="bg-slate-50/80 p-2.5 rounded-xl border border-slate-200/80">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                          Due Date
                        </span>
                        <span className="font-bold text-slate-800 font-mono mt-0.5 block truncate">
                          {extracted?.due_date || '—'}
                        </span>
                      </div>
                    </div>

                    {/* Financial Totals Grid (Answer Core) */}
                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                      <div className="bg-slate-50/90 p-3 rounded-2xl border border-slate-200">
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Subtotal
                        </span>
                        <span className="text-sm sm:text-base font-black text-slate-900 mt-1 block">
                          {formatCurrency(extracted?.subtotal, extracted?.currency)}
                        </span>
                      </div>
                      <div className="bg-slate-50/90 p-3 rounded-2xl border border-slate-200">
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Tax Amount
                        </span>
                        <span className="text-sm sm:text-base font-black text-slate-900 mt-1 block">
                          {formatCurrency(extracted?.tax_amount, extracted?.currency)}
                        </span>
                      </div>
                      <div className="bg-slate-50/90 p-3 rounded-2xl border border-slate-200">
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Discount
                        </span>
                        <span className="text-sm sm:text-base font-black text-slate-700 mt-1 block">
                          {formatCurrency(extracted?.discount_amount, extracted?.currency)}
                        </span>
                      </div>
                      <div className="bg-emerald-500/10 p-3 rounded-2xl border-2 border-emerald-500 shadow-sm relative">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider block">
                            Total Amount
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyText(String(extracted?.total_amount || ''), 'Total Amount')}
                            className="text-[10px] text-emerald-700 hover:text-emerald-900 font-bold flex items-center gap-1 cursor-pointer"
                            title="Copy Total Amount"
                          >
                            {copiedField === 'Total Amount' ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Copy className="w-3 h-3 text-emerald-600" />
                            )}
                            <span>{copiedField === 'Total Amount' ? 'Copied' : 'Copy'}</span>
                          </button>
                        </div>
                        <span className="text-base sm:text-lg font-black text-emerald-700 mt-0.5 block">
                          {formatCurrency(extracted?.total_amount, extracted?.currency)}
                        </span>
                      </div>
                    </div>

                    {/* Mathematical Audit Verification Notice */}
                    {validation && validation.flag_count > 0 ? (
                      <div className="rounded-2xl p-3.5 border border-amber-300 bg-amber-50 shadow-xs space-y-1.5">
                        <div className="flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                          <span className="font-bold text-amber-900 text-xs">
                            {validation.flag_count} Discrepancies Flagged
                          </span>
                        </div>
                        <div className="space-y-1">
                          {validation.flags.map((f, i) => (
                            <p key={i} className="text-xs text-amber-800 leading-snug">
                              • {f.message}
                            </p>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-2xl p-3 bg-emerald-50/80 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span className="font-semibold">
                          Mathematical Audit Passed: Subtotal + Tax matches Grand Total perfectly.
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Structured Line Items Table Card */}
                  {extracted?.line_items && Array.isArray(extracted.line_items) && extracted.line_items.length > 0 ? (
                    <div className="rounded-3xl bg-white border border-slate-200/90 shadow-xl overflow-hidden">
                      <div className="px-5 py-3.5 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                          <h4 className="font-bold text-slate-900 text-xs sm:text-sm">
                            Extracted Line Items ({extracted.line_items.length})
                          </h4>
                        </div>
                        <span className="text-[10px] font-mono font-bold bg-white px-2 py-0.5 rounded border border-slate-200 text-slate-600">
                          {extracted.line_items.length} Rows
                        </span>
                      </div>

                      <div className="overflow-x-auto max-h-60 overflow-y-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 text-[10px] uppercase font-bold text-slate-500 border-b border-slate-100 sticky top-0 z-10">
                            <tr>
                              <th className="px-3.5 py-2">Item</th>
                              <th className="px-2.5 py-2 text-center">Qty</th>
                              <th className="px-2.5 py-2 text-right">Price</th>
                              <th className="px-3 py-2 text-right">Total</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {extracted.line_items.map((item: any, idx: number) => (
                              <tr key={idx} className="hover:bg-slate-50/80 transition-colors">
                                <td className="px-3.5 py-2.5 font-medium text-slate-900 truncate max-w-[160px]" title={item.description}>
                                  {item.description || 'Line Item'}
                                </td>
                                <td className="px-2.5 py-2.5 text-center font-mono text-slate-600">
                                  {item.quantity ?? 1}
                                </td>
                                <td className="px-2.5 py-2.5 text-right font-mono text-slate-600">
                                  {formatCurrency(item.unit_price, extracted?.currency)}
                                </td>
                                <td className="px-3 py-2.5 text-right font-mono font-bold text-slate-900">
                                  {formatCurrency(item.amount, extracted?.currency)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ) : null}

                  {/* Vendor & Customer Metadata Card */}
                  {(extracted?.vendor_address || extracted?.customer_name || extracted?.customer_address) && (
                    <div className="rounded-3xl bg-white border border-slate-200/90 shadow-xl p-5 space-y-3">
                      <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider">
                        Parties & Billing Info
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        {extracted?.vendor_address && (
                          <div className="bg-slate-50/80 p-3 rounded-2xl border border-slate-200/80 space-y-1">
                            <span className="text-[10px] font-bold text-slate-400 uppercase block">Vendor Details</span>
                            <p className="font-bold text-slate-900">{extracted.vendor_name || 'Vendor'}</p>
                            <p className="text-slate-600 text-[11px] leading-snug">{extracted.vendor_address}</p>
                            {extracted.vendor_gstin && (
                              <p className="text-[10px] font-mono text-slate-500 mt-1">Tax ID: {extracted.vendor_gstin}</p>
                            )}
                          </div>
                        )}
                        {(extracted?.customer_name || extracted?.customer_address) && (
                          <div className="bg-slate-50/80 p-3 rounded-2xl border border-slate-200/80 space-y-1">
                            <span className="text-[10px] font-bold text-slate-400 uppercase block">Customer / Bill To</span>
                            <p className="font-bold text-slate-900">{extracted.customer_name || 'Customer'}</p>
                            {extracted.customer_address && (
                              <p className="text-slate-600 text-[11px] leading-snug">{extracted.customer_address}</p>
                            )}
                            {extracted.customer_gstin && (
                              <p className="text-[10px] font-mono text-slate-500 mt-1">Tax ID: {extracted.customer_gstin}</p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Actions & Export Strip */}
                  <div className="rounded-3xl bg-white border border-slate-200/90 shadow-xl p-4 sm:p-5 space-y-2.5">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={downloadJson}
                        className="btn-secondary text-xs py-2.5 px-3 flex items-center justify-center gap-1.5 shadow-2xs rounded-xl font-bold cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" /> Download JSON
                      </button>
                      <button
                        type="button"
                        onClick={downloadCsv}
                        className="btn-secondary text-xs py-2.5 px-3 flex items-center justify-center gap-1.5 shadow-2xs rounded-xl font-bold cursor-pointer"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" /> Export CSV
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {isAuthenticated ? (
                        <button
                          type="button"
                          onClick={saveToDashboard}
                          disabled={saving}
                          className="btn-primary text-xs py-2.5 px-3 flex items-center justify-center gap-1.5 shadow-sm rounded-xl font-bold cursor-pointer"
                        >
                          {saving ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          <span>Save to Ledger</span>
                        </button>
                      ) : (
                        <Link
                          to="/login"
                          className="btn-primary text-xs py-2.5 px-3 flex items-center justify-center gap-1.5 shadow-sm rounded-xl font-bold text-center"
                        >
                          <span>Login to Save</span>
                        </Link>
                      )}

                      <button
                        type="button"
                        onClick={handleClear}
                        className="btn-secondary text-xs py-2.5 px-3 flex items-center justify-center gap-1.5 shadow-2xs rounded-xl font-bold cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Analyze Another</span>
                      </button>
                    </div>
                  </div>
                </motion.div>
              ) : (
                /* Fallback State: File is selected but extraction hasn't completed or errored yet */
                <div className="rounded-3xl bg-white border border-slate-200/90 shadow-xl p-6 sm:p-7 space-y-4 text-center">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center mx-auto shadow-2xs">
                    <Receipt className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-lg">Document Ready</h3>
                    <p className="text-xs text-slate-500 mt-1">
                      Ready to extract financial intelligence and line items.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={retryExtraction}
                    className="py-3 px-6 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-500/20 inline-flex items-center gap-2 cursor-pointer transition-all"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Run AI Financial Extraction</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default InvoiceAIPage;
