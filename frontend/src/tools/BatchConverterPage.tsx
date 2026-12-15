import React, { useState, useRef, useMemo, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Layers,
  Upload,
  FileText,
  Trash2,
  Play,
  RefreshCw,
  Sliders,
  FileSpreadsheet,
  Image as ImageIcon,
  ShieldCheck,
  Info,
  Filter,
  Cpu,
  Brain,
  ChevronDown,
  Check,
} from 'lucide-react';
import { uploadWithProgress } from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import toast from 'react-hot-toast';
import { BackToToolsButton } from '@/components/BackToToolsButton';
import { BatchFileItem, BatchResultSummary } from './batch/types';
import { BatchOperationSelector } from './batch/BatchOperationSelector';
import { BatchResultCard } from './batch/BatchResultCard';
import { BatchFileQueue } from './batch/BatchFileQueue';
import { GuestModeBanner } from './common/GuestModeBanner';
import { useToolKeyboardAndPaste } from '@/hooks/useToolKeyboardAndPaste';

const OPERATIONS = [
  {
    id: 'pdf_to_docx',
    title: 'PDF to Word (.docx)',
    description: 'Extract formatted layout, tables, and text into editable Microsoft Word documents',
    icon: FileText,
    accept: '.pdf,application/pdf',
    badge: 'Popular',
    targetExt: '.docx',
  },
  {
    id: 'docx_to_pdf',
    title: 'Word (.docx) to PDF',
    description: 'Render DOCX documents into universal, print-ready PDF files',
    icon: FileSpreadsheet,
    accept: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    badge: 'Fast',
    targetExt: '.pdf',
  },
  {
    id: 'pdf_to_jpg',
    title: 'PDF to High-Res JPG',
    description: 'Render each page as 150 DPI JPEG images packaged in dedicated subfolders',
    icon: ImageIcon,
    accept: '.pdf,application/pdf',
    badge: '150 DPI',
    targetExt: '.jpg',
  },
  {
    id: 'pdf_to_txt',
    title: 'PDF to Plain Text (.txt)',
    description: 'High-speed text extraction for LLM datasets, embeddings, and NLP pipelines',
    icon: FileText,
    accept: '.pdf,application/pdf',
    badge: 'Lightweight',
    targetExt: '.txt',
  },
  {
    id: 'image_compress',
    title: 'Bulk Image Compression',
    description: 'Compress JPG, PNG, and WebP images while maintaining crisp visual fidelity',
    icon: Sliders,
    accept: '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp',
    badge: 'Smart Lossy',
    targetExt: 'Compressed',
  },
];

interface AIModelConfig {
  id: 'neural_v4' | 'fast_turbo' | 'lossless_vector';
  name: string;
  shortName: string;
  icon: string;
  tag: string;
  badgeColor: string;
  desc: string;
  speed: string;
}

const AI_MODELS: AIModelConfig[] = [
  {
    id: 'neural_v4',
    name: 'Neural Layout AI v4.2',
    shortName: 'Neural Layout v4.2',
    icon: '🧠',
    tag: 'Recommended',
    badgeColor: 'bg-indigo-100 text-indigo-700 border-indigo-200',
    desc: 'Deep neural layout reconstruction preserving complex typography, multi-columns, and vector graphics.',
    speed: 'Ultra Precise',
  },
  {
    id: 'fast_turbo',
    name: 'Turbo Stream Core',
    shortName: 'Turbo Stream Core',
    icon: '⚡',
    tag: '10x Speed',
    badgeColor: 'bg-amber-100 text-amber-800 border-amber-200',
    desc: 'Lightweight parallel pipeline optimized for high-volume conversion runs at maximum throughput.',
    speed: 'Instant • 10x',
  },
  {
    id: 'lossless_vector',
    name: 'Lossless Vector Engine',
    shortName: 'Lossless Vector',
    icon: '💎',
    tag: '100% Lossless',
    badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    desc: 'Pixel-perfect vector fidelity and document font embedding without lossy rasterization or compression.',
    speed: 'High Fidelity',
  },
];

export const BatchConverterPage: React.FC = () => {
  const [selectedOp, setSelectedOp] = useState<string>('pdf_to_docx');
  const [quality, setQuality] = useState<number>(80);
  const [aiModel, setAiModel] = useState<'neural_v4' | 'fast_turbo' | 'lossless_vector'>('neural_v4');
  const [isModelDropdownOpen, setIsModelDropdownOpen] = useState<boolean>(false);
  const modelDropdownRef = useRef<HTMLDivElement>(null);
  const [items, setItems] = useState<BatchFileItem[]>([]);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [result, setResult] = useState<BatchResultSummary | null>(null);

  // Advanced Queue Tools State
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<'default' | 'name-asc' | 'name-desc' | 'size-desc' | 'size-asc' | 'status'>('default');
  const [statusFilter, setStatusFilter] = useState<'all' | 'queued' | 'completed' | 'failed'>('all');
  const [isDragOverQueue, setIsDragOverQueue] = useState<boolean>(false);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);

  const batchToolId = selectedOp === 'image_compress' ? 'batch-image-converter' : 'batch-converter';

  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeOpConfig = OPERATIONS.find((op) => op.id === selectedOp) || OPERATIONS[0];
  const activeModelConfig = AI_MODELS.find((m) => m.id === aiModel) || AI_MODELS[0];

  // Close model dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (modelDropdownRef.current && !modelDropdownRef.current.contains(event.target as Node)) {
        setIsModelDropdownOpen(false);
      }
    };
    if (isModelDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isModelDropdownOpen]);

  // Live timer during batch conversion
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;
    if (isProcessing) {
      setElapsedSeconds(0);
      interval = setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isProcessing]);

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins > 0 ? `${mins}m ` : ''}${secs}s`;
  };

  const getFileExtension = (filename: string) => {
    const parts = filename.split('.');
    return parts.length > 1 ? parts.pop()?.toUpperCase() || 'FILE' : 'FILE';
  };

  const isValidFileType = (file: File, opId: string): boolean => {
    const ext = '.' + (file.name.split('.').pop()?.toLowerCase() || '');
    switch (opId) {
      case 'pdf_to_docx':
      case 'pdf_to_jpg':
      case 'pdf_to_txt':
        return ext === '.pdf';
      case 'docx_to_pdf':
        return ext === '.docx';
      case 'image_compress':
        return ['.jpg', '.jpeg', '.png', '.webp'].includes(ext);
      default:
        return true;
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    addFiles(Array.from(e.target.files));
    e.target.value = '';
  };

  const location = useLocation();
  const navigate = useNavigate();
  const processedIncomingRef = useRef<File[] | null>(null);

  useToolKeyboardAndPaste({
    acceptExtensions: ['pdf', 'docx', 'doc', 'jpg', 'jpeg', 'png', 'webp'],
    multiple: true,
    onPasteFiles: (pasted) => addFiles(pasted),
    pasteToastLabel: false, // addFiles displays its own queue summary & auto-switch toast
    unsupportedPasteMessage: 'Supported clipboard formats for Batch Studio: PDF, DOCX, JPG, PNG, WebP.',
    onSubmit: () => runBatchConversion(),
    canSubmit: items.length > 0 && !isProcessing,
    onEscape: () => clearQueue(),
    canEscape: items.length > 0 && !isProcessing,
    disabled: isModelDropdownOpen,
  });

  // Load incoming files passed via navigation state from global upload
  useEffect(() => {
    const state = location.state as { incomingFiles?: File[]; targetOp?: string } | null;
    const incoming = state?.incomingFiles;
    const targetOp = state?.targetOp;
    if (incoming && incoming.length > 0 && processedIncomingRef.current !== incoming) {
      processedIncomingRef.current = incoming;
      let detectedOp = targetOp || selectedOp;
      if (!targetOp) {
        const firstExt = '.' + (incoming[0].name.split('.').pop()?.toLowerCase() || '');
        if (['.docx', '.doc'].includes(firstExt)) {
          detectedOp = 'docx_to_pdf';
        } else if (['.jpg', '.jpeg', '.png', '.webp'].includes(firstExt)) {
          detectedOp = 'image_compress';
        } else if (firstExt === '.pdf') {
          detectedOp = 'pdf_to_docx';
        }
      }
      setSelectedOp(detectedOp);
      // Small tick to ensure selectedOp is synced
      setTimeout(() => {
        addFiles(incoming, detectedOp);
      }, 50);
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.state, location.pathname, navigate]);

  const addFiles = (incomingFiles: File[], overrideOp?: string) => {
    if (isProcessing) {
      toast.error('Cannot add files while batch processing is active.');
      return;
    }

    // Filter out macOS hidden metadata, empty or zero-byte files
    const cleanFiles = incomingFiles.filter(
      (f) => !f.name.startsWith('.') && !f.name.startsWith('__MACOSX') && f.size > 0
    );

    if (cleanFiles.length === 0) {
      toast.error('No valid files detected.');
      return;
    }

    let opToUse = overrideOp || selectedOp;
    const firstExt = '.' + (cleanFiles[0].name.split('.').pop()?.toLowerCase() || '');

    // Smart Auto-detection: If uploaded files do not match current operation, auto-switch to correct pipeline
    if (!overrideOp && !isValidFileType(cleanFiles[0], opToUse)) {
      if (firstExt === '.docx' || firstExt === '.doc') {
        opToUse = 'docx_to_pdf';
        setSelectedOp('docx_to_pdf');
        toast.success('Auto-switched to Word to PDF pipeline', { icon: '🔄' });
      } else if (['.jpg', '.jpeg', '.png', '.webp'].includes(firstExt)) {
        opToUse = 'image_compress';
        setSelectedOp('image_compress');
        toast.success('Auto-switched to Bulk Image Compression', { icon: '🔄' });
      } else if (firstExt === '.pdf') {
        opToUse = 'pdf_to_docx';
        setSelectedOp('pdf_to_docx');
        toast.success('Auto-switched to PDF to Word pipeline', { icon: '🔄' });
      }
    }

    const opConfig = OPERATIONS.find((op) => op.id === opToUse) || activeOpConfig;

    // Validate format against active operation
    const validFiles = cleanFiles.filter((f) => isValidFileType(f, opToUse));
    const invalidCount = cleanFiles.length - validFiles.length;

    if (validFiles.length === 0) {
      if (invalidCount > 0) {
        toast.error(`Selected file(s) do not match required format for ${opConfig.title} (${opConfig.accept}).`);
      } else {
        toast.error('No valid files detected.');
      }
      return;
    }

    if (invalidCount > 0) {
      toast(`Skipped ${invalidCount} non-matching file(s).`, { icon: 'ℹ️' });
    }

    const currentCount = items.length;
    let filesToAdd = validFiles;

    if (currentCount + filesToAdd.length > 50) {
      const remainingSlots = Math.max(0, 50 - currentCount);
      toast.error(`Maximum batch limit is 50 files. Added ${remainingSlots} files.`);
      filesToAdd = filesToAdd.slice(0, remainingSlots);
    }

    if (filesToAdd.length === 0) return;

    const newItems: BatchFileItem[] = filesToAdd.map((file) => ({
      id: `${file.name}-${file.lastModified}-${Math.random().toString(36).substring(2, 9)}`,
      file,
      name: file.name,
      size: file.size,
      status: 'queued',
    }));

    setItems((prev) => [...prev, ...newItems]);
    // Reset completed results banner if adding new items
    if (result) setResult(null);
    toast.success(`Queued ${newItems.length} file${newItems.length > 1 ? 's' : ''} for processing.`);
  };

  // Automatically process files passed via router state (e.g. from bottom nav upload sheet)
  useEffect(() => {
    const incoming = (location.state as { incomingFiles?: File[] })?.incomingFiles;
    if (incoming && incoming.length > 0) {
      const firstExt = '.' + (incoming[0].name.split('.').pop()?.toLowerCase() || '');
      let targetOp = selectedOp;
      if (['.jpg', '.jpeg', '.png', '.webp'].includes(firstExt)) {
        targetOp = 'image_compress';
        setSelectedOp('image_compress');
      } else if (firstExt === '.docx') {
        targetOp = 'docx_to_pdf';
        setSelectedOp('docx_to_pdf');
      } else if (firstExt === '.pdf') {
        targetOp = 'pdf_to_docx';
        setSelectedOp('pdf_to_docx');
      }

      addFiles(incoming, targetOp);
      const curState = window.history.state;
      if (curState && typeof curState === 'object') {
        window.history.replaceState(
          {
            ...curState,
            usr: {
              ...(curState.usr || {}),
              incomingFiles: undefined,
            },
          },
          document.title
        );
      }
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      if (document.documentElement) document.documentElement.scrollTop = 0;
      if (document.body) document.body.scrollTop = 0;
    }
  }, [location.state]);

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
    setSearchQuery('');
  };

  const deduplicateQueue = () => {
    if (isProcessing || items.length <= 1) return;
    const seen = new Set<string>();
    const unique: BatchFileItem[] = [];
    let duplicates = 0;

    for (const item of items) {
      const key = `${item.name.toLowerCase()}-${item.size}`;
      if (seen.has(key)) {
        duplicates++;
      } else {
        seen.add(key);
        unique.push(item);
      }
    }

    if (duplicates === 0) {
      toast.success('Queue is verified: No duplicates found.');
      return;
    }

    setItems(unique);
    toast.success(`Removed ${duplicates} duplicate file${duplicates > 1 ? 's' : ''} from queue.`);
  };

  const exportManifest = () => {
    if (!result) return;
    const manifest = {
      engine: 'ConvertXAI Batch Processing Studio Pro',
      timestamp: new Date().toISOString(),
      batch_id: result.batchId,
      operation: result.operation,
      concurrency_mode: 'multi_threaded_parallel',
      summary: {
        total_files: result.totalFiles,
        successful_count: result.successfulCount,
        failed_count: result.failedCount,
        zip_filename: result.zipFilename,
        zip_size_bytes: result.zipSizeBytes,
      },
      files: result.items.map((it) => ({
        original_name: it.filename,
        output_name: it.output_name || null,
        status: it.status,
        output_size_bytes: it.size || null,
        error: it.error || null,
      })),
    };

    const blob = new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Batch_Manifest_${result.batchId.slice(0, 8)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success('Batch audit manifest downloaded.');
  };

  const runBatchConversion = async () => {
    if (items.length === 0) {
      toast.error('Please add at least one file to convert');
      return;
    }

    setIsProcessing(true);
    setUploadProgress(10);
    setResult(null);

    // Update item states to processing
    setItems((prev) => prev.map((item) => ({ ...item, status: 'processing', error: undefined })));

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
        credentials: 'include',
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

      for (;;) {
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

  const estimatedSeconds = useMemo(() => {
    if (items.length === 0) return 0;
    const perFile = selectedOp === 'pdf_to_txt' ? 0.6 : 1.2;
    return Math.max(1, Math.round(items.length * perFile));
  }, [items.length, selectedOp]);

  // Filtered and Sorted Items in the queue
  const displayItems = useMemo(() => {
    let list = [...items];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter((it) => it.name.toLowerCase().includes(q));
    }

    if (statusFilter !== 'all') {
      list = list.filter((it) => it.status === statusFilter);
    }

    if (sortBy === 'name-asc') {
      list.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortBy === 'name-desc') {
      list.sort((a, b) => b.name.localeCompare(a.name));
    } else if (sortBy === 'size-desc') {
      list.sort((a, b) => b.size - a.size);
    } else if (sortBy === 'size-asc') {
      list.sort((a, b) => a.size - b.size);
    } else if (sortBy === 'status') {
      list.sort((a, b) => a.status.localeCompare(b.status));
    }

    return list;
  }, [items, searchQuery, sortBy, statusFilter]);

  return (
    <div className="text-slate-900 dark:text-slate-100 pt-[66px] sm:pt-[72px] pb-4 sm:pb-6 px-3 sm:px-6 lg:px-8 relative z-10">
      {/* Hidden file picker */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileSelect}
        multiple
        accept={activeOpConfig.accept}
        className="hidden"
      />

      {/* Top Navigation & Status Bar */}
      <div className="max-w-7xl mx-auto mb-3">
        <div className="flex items-center justify-between gap-2.5 sm:gap-3">
          <BackToToolsButton defaultCategory="pdf" />
          <div className="flex items-center gap-1.5 sm:gap-2 text-xs font-semibold px-2.5 sm:px-3.5 py-1.5 rounded-full bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-800 shadow-2xs whitespace-nowrap shrink-0">
            <Cpu className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400 animate-pulse shrink-0" />
            <span className="hidden sm:inline">Batch Studio Pro • Multi-Threaded Engine</span>
            <span className="sm:hidden">Batch Studio Pro</span>
          </div>
        </div>
      </div>

      {/* Header Banner */}
      <div className="max-w-7xl mx-auto mb-3.5 sm:mb-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 sm:gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-3.5 sm:pb-4">
          <div className="min-w-0">
            <div className="flex items-start sm:items-center gap-3 mb-2">
              <div className="w-11 h-11 shrink-0 rounded-2xl bg-gradient-to-tr from-brand-600 to-brand-500 flex items-center justify-center shadow-md shadow-brand-500/20 text-white">
                <Layers className="w-6 h-6 shrink-0" />
              </div>
              <h1 className="text-xl sm:text-3xl font-black tracking-tight leading-tight text-slate-900 dark:text-white min-w-0 flex-1">
                Batch File Converter &amp; <span className="text-brand-600 dark:text-brand-400">Processing Engine</span>
              </h1>
              <span className="hidden sm:inline-block shrink-0 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider rounded-full bg-brand-50 text-brand-800 border border-brand-200">
                High-Throughput
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 max-w-2xl font-medium leading-snug">
              Convert up to 50 files in parallel and download one ZIP archive.
            </p>
          </div>

          {/* Pro Action Controls & Advanced AI Model Selector */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 shrink-0 w-full md:w-auto">
            {/* Custom Interactive AI Engine Selector */}
            <div className="relative w-full sm:w-auto" ref={modelDropdownRef}>
              <button
                type="button"
                onClick={() => setIsModelDropdownOpen((prev) => !prev)}
                className="w-full sm:w-auto justify-between group px-3 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 hover:border-indigo-300 text-slate-800 shadow-2xs hover:shadow-xs transition-all flex items-center gap-2.5 cursor-pointer text-xs font-semibold"
                aria-expanded={isModelDropdownOpen}
                aria-haspopup="listbox"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div className="flex items-center gap-1.5 text-indigo-600 shrink-0">
                    <Brain className="w-4 h-4 shrink-0 group-hover:scale-110 transition-transform" />
                    <span className="text-[11px] font-bold text-slate-500 hidden sm:inline uppercase tracking-wider">
                      Model:
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 bg-indigo-50/80 px-2.5 py-1 rounded-lg border border-indigo-100/80 min-w-0">
                    <span className="text-sm leading-none shrink-0">{activeModelConfig.icon}</span>
                    <span className="text-xs font-bold text-indigo-900 whitespace-nowrap truncate">
                      {activeModelConfig.name}
                    </span>
                  </div>
                </div>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-600 transition-transform duration-200 shrink-0 ${
                    isModelDropdownOpen ? 'rotate-180 text-indigo-600' : ''
                  }`}
                />
              </button>

              {/* Floating Dropdown Menu */}
              <AnimatePresence>
                {isModelDropdownOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.98 }}
                    transition={{ duration: 0.15 }}
                    className="absolute left-0 sm:left-auto sm:right-0 top-full mt-2 w-[calc(100vw-2.5rem)] max-w-sm sm:w-84 rounded-2xl bg-white border border-slate-200/90 shadow-2xl shadow-indigo-950/15 z-50 overflow-hidden"
                  >
                    <div className="px-3.5 py-2.5 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between">
                      <div className="flex items-center space-x-1.5 text-xs font-bold text-slate-700 uppercase tracking-wider">
                        <Cpu className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Select AI Engine</span>
                      </div>
                      <span className="text-[10px] font-semibold text-slate-500 bg-white px-2 py-0.5 rounded border border-slate-200">
                        {activeModelConfig.speed}
                      </span>
                    </div>

                    <div className="p-1.5 space-y-1">
                      {AI_MODELS.map((m) => {
                        const isSelected = aiModel === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setAiModel(m.id);
                              setIsModelDropdownOpen(false);
                              toast.success(`Active AI Engine: ${m.name}`);
                            }}
                            className={`w-full text-left p-2.5 rounded-xl transition-all cursor-pointer flex items-start space-x-3 ${
                              isSelected
                                ? 'bg-indigo-50/90 border border-indigo-200/90 shadow-2xs'
                                : 'hover:bg-slate-50 border border-transparent'
                            }`}
                          >
                            <span className="text-xl shrink-0 mt-0.5">{m.icon}</span>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-1.5 mb-0.5">
                                <span
                                  className={`text-xs font-bold truncate ${
                                    isSelected ? 'text-indigo-950' : 'text-slate-800'
                                  }`}
                                >
                                  {m.name}
                                </span>
                                <span
                                  className={`text-[9px] uppercase font-bold tracking-wider px-2 py-0.5 rounded border whitespace-nowrap shrink-0 ${m.badgeColor}`}
                                >
                                  {m.tag}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 leading-snug line-clamp-2 font-medium">
                                {m.desc}
                              </p>
                            </div>
                            {isSelected && (
                              <Check className="w-4 h-4 text-indigo-600 mt-1 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {items.length > 1 && (
              <button
                type="button"
                onClick={deduplicateQueue}
                disabled={isProcessing}
                className="px-3 py-2 rounded-xl bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 hover:text-slate-900 border border-slate-200/90 shadow-2xs flex items-center space-x-1.5 transition cursor-pointer disabled:opacity-50"
                title="Remove duplicate files by name and size"
              >
                <Filter className="w-3.5 h-3.5 text-indigo-600" />
                <span>Deduplicate</span>
              </button>
            )}

            {items.length > 0 && (
              <button
                type="button"
                onClick={clearQueue}
                disabled={isProcessing}
                className="px-3 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-xs font-semibold text-red-600 border border-red-200 flex items-center space-x-1.5 transition cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear Queue</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <GuestModeBanner className="max-w-7xl mx-auto mb-3.5 sm:mb-4" />

      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 lg:gap-8">
        {/* Left Column: Source Upload First (Step 1), then Operation Selector (Step 2) (5 cols) */}
        <div className="lg:col-span-5 space-y-4 sm:space-y-6">
          {/* Step 1: Upload Zone Card (FIRST) */}
          <div className="bg-white/90 backdrop-blur-md border border-slate-200/90 rounded-2xl p-3.5 sm:p-5 shadow-xs">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-2 mb-3.5 sm:mb-4">
              <span className="w-5 h-5 shrink-0 rounded-full bg-indigo-600 text-white flex items-center justify-center text-xs font-bold">1</span>
              <span className="min-w-0 leading-snug">Source Document Ingestion (Upload First)</span>
            </h2>

            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-slate-300 hover:border-indigo-500 rounded-xl p-5 sm:p-7 text-center cursor-pointer transition-all bg-slate-50/60 hover:bg-indigo-50/30 group"
            >
              <div className="w-14 h-14 rounded-2xl bg-indigo-50 group-hover:bg-indigo-100 text-indigo-600 border border-indigo-100 flex items-center justify-center mx-auto mb-3 transition group-hover:scale-105 shadow-2xs">
                <Upload className="w-7 h-7" />
              </div>
              <p className="text-sm font-bold text-slate-900 mb-1">
                Click to browse or drop files here
              </p>
              <p className="text-xs text-slate-500 font-medium">
                Supports up to 50 files simultaneously ({activeOpConfig.accept.split(',')[0]})
              </p>
            </div>

            <div className="mt-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isProcessing}
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white text-xs font-bold flex items-center justify-center gap-2 transition shadow-md shadow-indigo-500/20 active:scale-[0.99] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 shrink-0" />
                <span>Select Source Files</span>
              </button>
            </div>

            {/* Quick Engine Telemetry */}
            <div className="mt-3.5 sm:mt-4 grid grid-cols-3 gap-1.5 sm:gap-2 text-center">
              <div className="px-1.5 py-2 sm:p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col items-center justify-center min-w-0">
                <div className="text-[9px] min-[380px]:text-[10px] font-bold text-slate-500 uppercase tracking-tight sm:tracking-normal truncate max-w-full">Concurrency</div>
                <div className="text-[11px] sm:text-xs font-bold text-indigo-700 mt-0.5 whitespace-nowrap">8x Workers</div>
              </div>
              <div className="px-1.5 py-2 sm:p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col items-center justify-center min-w-0">
                <div className="text-[9px] min-[380px]:text-[10px] font-bold text-slate-500 uppercase tracking-tight sm:tracking-normal truncate max-w-full">Privacy</div>
                <div className="text-[11px] sm:text-xs font-bold text-emerald-700 mt-0.5 whitespace-nowrap">RAM Sandbox</div>
              </div>
              <div className="px-1.5 py-2 sm:p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col items-center justify-center min-w-0">
                <div className="text-[9px] min-[380px]:text-[10px] font-bold text-slate-500 uppercase tracking-tight sm:tracking-normal truncate max-w-full">Package</div>
                <div className="text-[11px] sm:text-xs font-bold text-purple-700 mt-0.5 whitespace-nowrap">ZIP Archive</div>
              </div>
            </div>

            {/* Zero-Retention Security Assurance */}
            <div className="mt-3 flex items-start sm:items-center gap-2.5 text-xs text-emerald-800 bg-emerald-50/90 p-3 rounded-xl border border-emerald-200/80 font-medium">
              <ShieldCheck className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5 sm:mt-0" />
              <span>Zero-knowledge privacy: All files processed in volatile memory and purged automatically.</span>
            </div>
          </div>

          {/* Step 2: Select Target Operation (Modular Component) */}
          <BatchOperationSelector
            operations={OPERATIONS}
            selectedOp={selectedOp}
            isProcessing={isProcessing}
            quality={quality}
            onSelectOp={setSelectedOp}
            onSetQuality={setQuality}
          />
        </div>

        {/* Right Column: High-Performance Batch Queue & Results (7 cols) */}
        <div className="lg:col-span-7 space-y-4 sm:space-y-6">
          <div className="bg-white/90 backdrop-blur-md border border-slate-200/90 rounded-2xl p-3.5 sm:p-5 shadow-xs flex flex-col min-h-[420px] lg:min-h-[580px]">
            {/* Queue Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200/80 pb-4 mb-4">
              <div className="flex items-center space-x-3">
                <h2 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                  <span>Batch Processing Queue</span>
                  <span className="text-xs font-semibold text-slate-500">({items.length} items)</span>
                </h2>
                {items.length > 0 && (
                  <span className="text-xs font-mono font-semibold px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-700 border border-slate-200">
                    {formatBytes(totalQueueSize)}
                  </span>
                )}
              </div>

              {items.length > 0 && !result && (
                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={runBatchConversion}
                    disabled={isProcessing}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white font-semibold text-sm shadow-md shadow-indigo-500/25 flex items-center space-x-2 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isProcessing ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Processing ({uploadProgress}%)</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4 fill-current" />
                        <span>Start Batch ({items.length})</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>



            {/* Results Banner when finished (Sub-component) */}
            {result && (
              <BatchResultCard
                result={result}
                formatBytes={formatBytes}
                onExportManifest={exportManifest}
                onClearQueue={clearQueue}
                toolId={batchToolId}
              />
            )}

            {/* High-Performance Batch Queue List (Modular Component) */}
            <BatchFileQueue
              items={items}
              displayItems={displayItems}
              isProcessing={isProcessing}
              uploadProgress={uploadProgress}
              elapsedSeconds={elapsedSeconds}
              estimatedSeconds={estimatedSeconds}
              searchQuery={searchQuery}
              sortBy={sortBy}
              statusFilter={statusFilter}
              isDragOverQueue={isDragOverQueue}
              activeOpTitle={activeOpConfig.title}
              activeOpAccept={activeOpConfig.accept}
              formatBytes={formatBytes}
              formatTime={formatTime}
              getFileExtension={getFileExtension}
              onSearchChange={setSearchQuery}
              onSortChange={setSortBy}
              onStatusFilterChange={setStatusFilter}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragOverQueue(true);
              }}
              onDragLeave={() => setIsDragOverQueue(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragOverQueue(false);
                handleDrop(e);
              }}
              onRemoveItem={removeItem}
            />

            {/* Bottom Action Footer if items exist and not done */}
            {items.length > 0 && !result && (
              <div className="mt-4 pt-4 border-t border-slate-200/80 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center space-x-2 text-xs text-slate-600 font-medium">
                  <Info className="w-3.5 h-3.5 text-indigo-600" />
                  <span>
                    Ready to convert {items.length} file{items.length > 1 ? 's' : ''} to <strong>{activeOpConfig.targetExt}</strong>.
                  </span>
                </div>
                <button
                  type="button"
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
    </div>
  );
};

export default BatchConverterPage;
