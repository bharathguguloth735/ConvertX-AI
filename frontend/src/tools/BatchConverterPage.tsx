// DocuFlow AI — High-Performance Batch Processing & Bulk File Converter Studio
import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Layers,
  Upload,
  FileText,
  Archive,
  Download,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Play,
  Sparkles,
  RefreshCw,
  Sliders,
  FileSpreadsheet,
  Image as ImageIcon,
  ArrowRight,
  ShieldCheck,
  Zap,
  Info
} from 'lucide-react';
import { uploadWithProgress } from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import toast from 'react-hot-toast';
import { getDownloadUrlWithToken, downloadFile } from '@/utils/downloadHelper';
import { BackToToolsButton } from '@/components/BackToToolsButton';
import { PaymentModal } from '@/components/payment/PaymentModal';
import { SUBSCRIPTION_PLANS } from '@/utils/tools';

interface BatchFileItem {
  id: string;
  file: File;
  name: string;
  size: number;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  error?: string;
  outputName?: string;
  outputSize?: number;
}

interface BatchResultSummary {
  batchId: string;
  operation: string;
  totalFiles: number;
  successfulCount: number;
  failedCount: number;
  zipFilename: string;
  zipSizeBytes: number;
  zipDownloadUrl: string;
  items: Array<{
    filename: string;
    output_name?: string;
    status: string;
    size?: number;
    error?: string;
  }>;
}

const OPERATIONS = [
  {
    id: 'pdf_to_docx',
    title: 'PDF to Word (.docx)',
    description: 'Extract formatted layout, tables, and text into editable Microsoft Word documents',
    icon: FileText,
    accept: '.pdf,application/pdf',
    badge: 'Popular',
  },
  {
    id: 'docx_to_pdf',
    title: 'Word (.docx) to PDF',
    description: 'Render DOCX documents into universal, print-ready PDF files',
    icon: FileSpreadsheet,
    accept: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    badge: 'Fast',
  },
  {
    id: 'pdf_to_jpg',
    title: 'PDF to High-Res JPG',
    description: 'Render each page as 150 DPI JPEG images packaged in dedicated subfolders',
    icon: ImageIcon,
    accept: '.pdf,application/pdf',
    badge: '150 DPI',
  },
  {
    id: 'pdf_to_txt',
    title: 'PDF to Plain Text (.txt)',
    description: 'High-speed text extraction for LLM datasets, embeddings, and NLP pipelines',
    icon: FileText,
    accept: '.pdf,application/pdf',
    badge: 'Lightweight',
  },
  {
    id: 'image_compress',
    title: 'Bulk Image Compression',
    description: 'Compress JPG, PNG, and WebP images while maintaining crisp visual fidelity',
    icon: Sliders,
    accept: '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp',
    badge: 'Smart Lossy',
  },
];

export const BatchConverterPage: React.FC = () => {
  const [selectedOp, setSelectedOp] = useState<string>('pdf_to_docx');
  const [quality, setQuality] = useState<number>(80);
  const [items, setItems] = useState<BatchFileItem[]>([]);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [result, setResult] = useState<BatchResultSummary | null>(null);

  const { user } = useAuthStore();
  const plan = (user?.plan || 'free').toLowerCase();
  const isFreePlan = plan === 'free' && user?.role !== 'admin';
  const [showUpgradeModal, setShowUpgradeModal] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeOpConfig = OPERATIONS.find((op) => op.id === selectedOp) || OPERATIONS[0];

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    addFiles(Array.from(e.target.files));
    e.target.value = '';
  };

  const addFiles = (newFiles: File[]) => {
    const totalCount = items.length + newFiles.length;
    if (totalCount > 50) {
      toast.error('Maximum batch limit is 50 files at once.');
      newFiles = newFiles.slice(0, 50 - items.length);
    }

    const newItems: BatchFileItem[] = newFiles.map((file) => ({
      id: `${file.name}-${file.lastModified}-${Math.random()}`,
      file,
      name: file.name,
      size: file.size,
      status: 'queued',
    }));

    setItems((prev) => [...prev, ...newItems]);
    toast.success(`Added ${newItems.length} file${newItems.length > 1 ? 's' : ''} to batch queue.`);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      addFiles(Array.from(e.dataTransfer.files));
    }
  };

  const removeItem = (id: string) => {
    if (isProcessing) return;
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const clearQueue = () => {
    if (isProcessing) return;
    setItems([]);
    setResult(null);
    setUploadProgress(0);
  };

  // Quick Demo Preset Loader
  const loadDemoBatch = () => {
    if (isProcessing) return;
    const dummyNames = [
      'Q3_Financial_Audit_Report.pdf',
      'Employment_Contract_NDA_2026.pdf',
      'Technical_Architecture_Overview.pdf',
      'Client_Onboarding_Handbook.pdf',
    ];

    const dummyFiles = dummyNames.map((name) => {
      const content = `%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Count 1/Kids[3 0 R]>>endobj\n3 0 obj<</Type/Page/MediaBox[0 0 595 842]/Parent 2 0 R/Contents 4 0 R>>endobj\n4 0 obj<</Length 55>>stream\nBT /F1 16 Tf 50 750 Td (ConvertX AI Batch Conversion Demo: ${name}) Tj ET\nendstream\nendobj\nxref\n0 5\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \n0000000216 00000 n \ntrailer<</Size 5/Root 1 0 R>>\nstartxref\n325\n%%EOF`;
      return new File([content], name, { type: 'application/pdf' });
    });

    setSelectedOp('pdf_to_docx');
    addFiles(dummyFiles);
  };

  const runBatchConversion = async () => {
    if (items.length === 0) {
      toast.error('Please add at least one file to convert');
      return;
    }

    if (isFreePlan) {
      toast.error('Batch Zip Processing requires Student, Pro, Business, or Enterprise plan.');
      setShowUpgradeModal(true);
      return;
    }

    setIsProcessing(true);
    setUploadProgress(10);
    setResult(null);

    // Update item states to processing
    setItems((prev) => prev.map((item) => ({ ...item, status: 'processing' })));

    try {
      const formData = new FormData();
      items.forEach((item) => {
        formData.append('files', item.file);
      });
      formData.append('operation', selectedOp);
      if (selectedOp === 'image_compress') {
        formData.append('quality', quality.toString());
      }

      const token = useAuthStore.getState().accessToken;
      const headers: Record<string, string> = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const apiBase = import.meta.env.VITE_API_URL || '/api';
      const response = await fetch(`${apiBase}/batch/convert-stream`, {
        method: 'POST',
        headers,
        body: formData,
      });

      if (!response.ok) {
        // Fallback to standard endpoint if streaming is not supported by proxy
        const res = await uploadWithProgress('/batch/convert', formData, (percent) => {
          setUploadProgress(percent);
        });
        const data = res.data;
        setResult({
          batchId: data.batch_id,
          operation: data.operation,
          totalFiles: data.total_files,
          successfulCount: data.successful_count,
          failedCount: data.failed_count,
          zipFilename: data.zip_filename,
          zipSizeBytes: data.zip_size_bytes,
          zipDownloadUrl: data.zip_download_url,
          items: data.items,
        });
        return;
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error('Response stream unavailable');

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed.startsWith('data: ')) {
            try {
              const event = JSON.parse(trimmed.slice(6));

              if (event.type === 'progress') {
                setUploadProgress(event.percent || 10);
                if (typeof event.index === 'number') {
                  setItems((prev) =>
                    prev.map((item, idx) => (idx === event.index ? { ...item, status: 'processing' } : item))
                  );
                }
              } else if (event.type === 'item_done') {
                const itemRes = event.item;
                if (typeof event.index === 'number') {
                  setItems((prev) =>
                    prev.map((item, idx) =>
                      idx === event.index
                        ? {
                            ...item,
                            status: itemRes.status === 'completed' ? 'completed' : 'failed',
                            outputName: itemRes.output_name,
                            outputSize: itemRes.size,
                            error: itemRes.error,
                          }
                        : item
                    )
                  );
                }
              } else if (event.type === 'complete') {
                const data = event.result;
                setResult({
                  batchId: data.batch_id,
                  operation: data.operation,
                  totalFiles: data.total_files,
                  successfulCount: data.successful_count,
                  failedCount: data.failed_count,
                  zipFilename: data.zip_filename,
                  zipSizeBytes: data.zip_size_bytes,
                  zipDownloadUrl: data.zip_download_url,
                  items: data.items,
                });
                setUploadProgress(100);
              }
            } catch {
              // Ignore partial or unparseable SSE line
            }
          }
        }
      }
    } catch (err: any) {
      const msg = err.response?.data?.detail || err.message || 'Batch conversion failed';
      toast.error(`Error: ${msg}`);
      setItems((prev) => prev.map((item) => ({ ...item, status: 'failed', error: msg })));
    } finally {
      setIsProcessing(false);
      setUploadProgress(100);
    }
  };

  const totalQueueSize = items.reduce((acc, it) => acc + it.size, 0);

  return (
    <div className="min-h-screen text-slate-900 pb-20 pt-20 px-4 sm:px-6 lg:px-8 relative z-10">
      {/* Top Navigation & Status Bar */}
      <div className="max-w-7xl mx-auto mb-6">
        <div className="flex items-center justify-between">
          <BackToToolsButton defaultCategory="pdf" />
          <div className="flex items-center gap-2 text-xs font-semibold px-3.5 py-1.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 shadow-2xs">
            <Layers className="w-3.5 h-3.5 text-indigo-600" />
            <span>Batch Studio • Parallel Multi-Threaded</span>
          </div>
        </div>
      </div>

      {/* Header Banner */}
      <div className="max-w-7xl mx-auto mb-8">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200/80 pb-6">
          <div>
            <div className="flex items-center space-x-3 mb-2">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-indigo-600 via-indigo-600 to-violet-600 flex items-center justify-center shadow-md shadow-indigo-500/20 text-white">
                <Layers className="w-6 h-6" />
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900">
                Batch File Converter & <span className="bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-600 bg-clip-text text-transparent">Processing Engine</span>
              </h1>
              <span className="hidden sm:inline-block px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider rounded-full bg-indigo-100 text-indigo-800 border border-indigo-200">
                Bulk ZIP Export
              </span>
            </div>
            <p className="text-sm text-slate-600 max-w-3xl font-medium leading-relaxed">
              Convert up to 50 documents and images simultaneously with parallel multi-threading. Download all converted outputs in an organized, lossless ZIP archive with zero cloud retention.
            </p>
            {isFreePlan && (
              <div className="mt-3 bg-amber-50 border border-amber-200 rounded-xl p-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2">
                  <Archive className="w-4 h-4 text-amber-600 shrink-0" />
                  <p className="text-xs text-amber-900 font-semibold">
                    <strong>Batch Zip Processing</strong> is unlocked for Student, Pro, Business, and Enterprise plans.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowUpgradeModal(true)}
                  className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold transition-colors whitespace-nowrap shadow-2xs cursor-pointer"
                >
                  Upgrade to Unlock
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center space-x-3 shrink-0">
            <button
              onClick={loadDemoBatch}
              disabled={isProcessing}
              className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 hover:text-slate-900 border border-slate-200/90 shadow-2xs flex items-center space-x-2 transition cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>Load 4 Sample PDFs</span>
            </button>
            {items.length > 0 && (
              <button
                onClick={clearQueue}
                disabled={isProcessing}
                className="px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-xs font-semibold text-red-600 border border-red-200 flex items-center space-x-2 transition cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear Queue</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Operation Selector & Upload Area (6 cols) */}
        <div className="lg:col-span-6 space-y-6">
          {/* Step 1: Select Target Operation */}
          <div className="bg-white/90 backdrop-blur-md border border-slate-200/90 rounded-2xl p-5 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center space-x-2">
                <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center text-xs font-bold">1</span>
                <span>Choose Conversion Mode</span>
              </h2>
            </div>

            <div className="space-y-2.5">
              {OPERATIONS.map((op) => {
                const IconComponent = op.icon;
                const isSelected = selectedOp === op.id;
                return (
                  <div
                    key={op.id}
                    onClick={() => {
                      if (!isProcessing) setSelectedOp(op.id);
                    }}
                    className={`p-3.5 rounded-xl border cursor-pointer transition-all flex items-start space-x-3.5 ${
                      isSelected
                        ? 'bg-indigo-50/80 border-indigo-500 ring-2 ring-indigo-500/20 shadow-xs'
                        : 'bg-slate-50/70 border-slate-200/80 hover:border-slate-300 hover:bg-white'
                    }`}
                  >
                    <div
                      className={`p-2 rounded-lg mt-0.5 transition-colors ${
                        isSelected ? 'bg-indigo-600 text-white shadow-xs' : 'bg-white text-slate-600 border border-slate-200/80'
                      }`}
                    >
                      <IconComponent className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-0.5">
                        <span className={`text-sm font-semibold ${isSelected ? 'text-indigo-950' : 'text-slate-800'}`}>{op.title}</span>
                        <span className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded border ${
                          isSelected ? 'bg-indigo-100 text-indigo-700 border-indigo-200' : 'bg-white text-slate-500 border-slate-200'
                        }`}>
                          {op.badge}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 leading-relaxed line-clamp-2 font-normal">{op.description}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Compression Presets for Batch Image Compress */}
            {selectedOp === 'image_compress' && (
              <div className="mt-4 pt-4 border-t border-slate-200">
                <div className="flex justify-between items-center mb-2.5">
                  <label className="text-xs font-semibold text-slate-700 flex items-center space-x-1.5">
                    <Sliders className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Compression Level</span>
                  </label>
                  <span className="text-xs font-bold text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-full border border-indigo-200">
                    {quality}% Quality
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { q: 60, label: 'Small File', sub: '60% • Max savings' },
                    { q: 75, label: 'Balanced', sub: '75% • Recommended' },
                    { q: 90, label: 'High Quality', sub: '90% • Crisp photo' },
                  ].map((p) => (
                    <button
                      key={p.q}
                      type="button"
                      onClick={() => setQuality(p.q)}
                      className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                        quality === p.q
                          ? 'bg-indigo-50 border-indigo-500 text-indigo-900 ring-2 ring-indigo-500/20 shadow-2xs'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-xs font-bold">{p.label}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">{p.sub}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Step 2: Upload Zone */}
          <div className="bg-white/90 backdrop-blur-md border border-slate-200/90 rounded-2xl p-5 shadow-xs">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center space-x-2 mb-4">
              <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center text-xs font-bold">2</span>
              <span>Upload Source Files</span>
            </h2>

            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-slate-300 hover:border-indigo-500 rounded-xl p-6 text-center cursor-pointer transition-all bg-slate-50/60 hover:bg-indigo-50/30 group"
            >
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileSelect}
                multiple
                accept={activeOpConfig.accept}
                className="hidden"
              />
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 group-hover:bg-indigo-100 text-indigo-600 border border-indigo-100 flex items-center justify-center mx-auto mb-3 transition group-hover:scale-105 shadow-2xs">
                <Upload className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-slate-800 mb-1">
                Click to browse or drop files here
              </p>
              <p className="text-xs text-slate-500 font-medium">
                Supports up to 50 files simultaneously ({activeOpConfig.accept})
              </p>
            </div>

            {/* Security Assurance */}
            <div className="mt-4 flex items-center space-x-2.5 text-xs text-emerald-800 bg-emerald-50/90 p-3 rounded-xl border border-emerald-200/80 font-medium">
              <ShieldCheck className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              <span>Zero-knowledge privacy: All files processed in volatile memory and purged automatically.</span>
            </div>
          </div>
        </div>

        {/* Right Column: Batch Queue & Results (6 cols) */}
        <div className="lg:col-span-6 space-y-6">
          <div className="bg-white/90 backdrop-blur-md border border-slate-200/90 rounded-2xl p-5 shadow-xs flex flex-col min-h-[520px]">
            {/* Queue Header */}
            <div className="flex items-center justify-between border-b border-slate-200/80 pb-4 mb-4">
              <div className="flex items-center space-x-3">
                <h2 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                  <span>Batch Processing Queue</span>
                  <span className="text-xs font-semibold text-slate-500">({items.length} items)</span>
                </h2>
                {items.length > 0 && (
                  <span className="text-xs font-mono font-semibold px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-700 border border-slate-200">
                    Total: {formatBytes(totalQueueSize)}
                  </span>
                )}
              </div>

              {items.length > 0 && !result && (
                <button
                  onClick={runBatchConversion}
                  disabled={isProcessing}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white font-semibold text-sm shadow-md shadow-indigo-500/25 flex items-center space-x-2 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isProcessing ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Processing... {uploadProgress}%</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-current" />
                      <span>Start Conversion ({items.length})</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Upload Progress Bar */}
            {isProcessing && (
              <div className="mb-4 bg-slate-50 p-3 rounded-xl border border-slate-200/80">
                <div className="flex justify-between text-xs text-slate-700 mb-1.5 font-semibold">
                  <span>Processing batch across CPU worker pool...</span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden">
                  <div
                    className="bg-gradient-to-r from-indigo-600 to-violet-600 h-full transition-all duration-300 rounded-full"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            {/* Results Banner when finished */}
            {result && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="mb-6 bg-emerald-50/90 border border-emerald-200 rounded-xl p-5 shadow-xs"
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div>
                    <div className="flex items-center space-x-2 text-emerald-800 font-bold text-sm mb-1">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>Batch Conversion Completed!</span>
                    </div>
                    <p className="text-xs text-slate-700 font-medium">
                      Successfully processed <span className="font-bold text-slate-900">{result.successfulCount}</span> of{' '}
                      <span className="font-bold text-slate-900">{result.totalFiles}</span> files. Packaged into a compressed ZIP archive.
                    </p>
                    <div className="mt-2 flex items-center space-x-3 text-xs text-slate-500 font-mono">
                      <span>Archive: {result.zipFilename}</span>
                      <span>•</span>
                      <span>Size: {formatBytes(result.zipSizeBytes)}</span>
                    </div>
                  </div>

                  <div className="flex items-center space-x-2">
                    <a
                      href={getDownloadUrlWithToken(result.zipDownloadUrl, result.zipFilename || `ConvertX_Batch_${Date.now()}.zip`)}
                      download={result.zipFilename || `ConvertX_Batch_${Date.now()}.zip`}
                      onClick={(e) => {
                        e.preventDefault();
                        downloadFile(result.zipDownloadUrl, result.zipFilename || `ConvertX_Batch_${Date.now()}.zip`);
                      }}
                      className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-xs font-bold tracking-wide uppercase shadow-md shadow-emerald-600/25 flex items-center space-x-2 transition cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>Download .ZIP</span>
                    </a>
                    <button
                      onClick={clearQueue}
                      className="p-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 border border-slate-200 shadow-2xs transition"
                      title="Convert Another Batch"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </motion.div>
            )}

            {/* Items List */}
            {items.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/40">
                <div className="w-16 h-16 rounded-2xl bg-white flex items-center justify-center text-slate-400 mb-3 border border-slate-200/90 shadow-2xs">
                  <Archive className="w-8 h-8 text-indigo-500" />
                </div>
                <h3 className="text-sm font-bold text-slate-800 mb-1">Queue is empty</h3>
                <p className="text-xs text-slate-500 max-w-sm mb-4 font-medium">
                  Select a conversion mode on the left and drop up to 50 files here to convert and package them as a unified ZIP archive.
                </p>
                <button
                  onClick={loadDemoBatch}
                  className="px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl flex items-center space-x-1.5 transition cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Try Demo Batch</span>
                </button>
              </div>
            ) : (
              <div className="flex-1 space-y-2 overflow-y-auto max-h-[460px] pr-1 scrollbar-thin scrollbar-thumb-slate-300">
                <AnimatePresence>
                  {items.map((item, index) => (
                    <motion.div
                      key={item.id}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      className={`p-3.5 rounded-xl border flex items-center justify-between transition-all ${
                        item.status === 'completed'
                          ? 'bg-emerald-50/80 border-emerald-200'
                          : item.status === 'failed'
                          ? 'bg-red-50/80 border-red-200'
                          : item.status === 'processing'
                          ? 'bg-indigo-50/80 border-indigo-200'
                          : 'bg-white border-slate-200 shadow-2xs'
                      }`}
                    >
                      <div className="flex items-center space-x-3 min-w-0">
                        <span className="text-xs font-mono font-semibold text-slate-400 w-5">{index + 1}.</span>
                        <div className="p-2 rounded-lg bg-slate-100 text-slate-600 border border-slate-200/80 flex-shrink-0">
                          <FileText className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-800 truncate max-w-xs sm:max-w-md">
                            {item.name}
                          </p>
                          <div className="flex items-center space-x-2 text-[11px] text-slate-500">
                            <span>{formatBytes(item.size)}</span>
                            {item.outputName && (
                              <>
                                <ArrowRight className="w-3 h-3 text-slate-400" />
                                <span className="text-indigo-600 font-semibold">{item.outputName}</span>
                              </>
                            )}
                            {item.error && <span className="text-red-600 font-medium italic">Error: {item.error}</span>}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center space-x-3 flex-shrink-0">
                        {item.status === 'queued' && (
                          <span className="text-[11px] font-semibold text-slate-600 px-2.5 py-0.5 rounded-md bg-slate-100 border border-slate-200">
                            Queued
                          </span>
                        )}
                        {item.status === 'processing' && (
                          <span className="text-[11px] font-semibold text-indigo-700 px-2.5 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 flex items-center space-x-1">
                            <RefreshCw className="w-3 h-3 animate-spin" />
                            <span>Converting</span>
                          </span>
                        )}
                        {item.status === 'completed' && (
                          <span className="text-[11px] font-semibold text-emerald-700 px-2.5 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 flex items-center space-x-1">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Ready</span>
                          </span>
                        )}
                        {item.status === 'failed' && (
                          <span className="text-[11px] font-semibold text-red-700 px-2.5 py-0.5 rounded-md bg-red-50 border border-red-200 flex items-center space-x-1">
                            <AlertCircle className="w-3 h-3" />
                            <span>Failed</span>
                          </span>
                        )}

                        {!isProcessing && (
                          <button
                            onClick={() => removeItem(item.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                            title="Remove from batch"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            )}

            {/* Bottom Action Footer if items exist and not done */}
            {items.length > 0 && !result && (
              <div className="mt-4 pt-4 border-t border-slate-200/80 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center space-x-2 text-xs text-slate-600 font-medium">
                  <Info className="w-3.5 h-3.5 text-indigo-600" />
                  <span>
                    Ready to convert {items.length} file{items.length > 1 ? 's' : ''} with operation "{activeOpConfig.title}".
                  </span>
                </div>
                <button
                  onClick={runBatchConversion}
                  disabled={isProcessing}
                  className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white font-bold text-xs tracking-wider uppercase shadow-md shadow-indigo-500/25 flex items-center justify-center space-x-2 transition cursor-pointer disabled:opacity-50"
                >
                  {isProcessing ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Processing Batch...</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-current" />
                      <span>Process & Package All (.ZIP)</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {showUpgradeModal && (
        <PaymentModal
          isOpen={showUpgradeModal}
          onClose={() => setShowUpgradeModal(false)}
          plan={SUBSCRIPTION_PLANS.find((p) => p.id === 'student') || SUBSCRIPTION_PLANS[1]}
          onPaymentSuccess={() => {
            setShowUpgradeModal(false);
            window.location.reload();
          }}
        />
      )}
    </div>
  );
};

export default BatchConverterPage;
