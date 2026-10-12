import React, { useState, useCallback, useEffect, useRef } from 'react';
import { useDropzone } from 'react-dropzone';
import { AnimatePresence } from 'framer-motion';
import {
  X, Info, Sparkles, Lock, ShieldCheck, Sliders
} from 'lucide-react';
import { uploadWithProgress, getUserFriendlyErrorMessage } from '@/api/client';
import apiClient from '@/api/client';
import { Link, useLocation } from 'react-router-dom';
import { useAuthStore } from '@/store/authStore';
import toast from 'react-hot-toast';
import { getDownloadUrlWithToken } from '@/utils/downloadHelper';
import { useModelTier } from '@/utils/modelTier';
import RatingModal from '@/components/RatingModal';
import BackToToolsButton from '@/components/BackToToolsButton';
import { ToolDropZone } from './common/ToolDropZone';
import { ToolPreviewStage } from './common/ToolPreviewStage';
import { ToolExecutionControls } from './common/ToolExecutionControls';
import { ToolResultCard } from './common/ToolResultCard';
import { getNextPlan } from '@/utils/tools';

export interface FileToolPageProps {
  title: string;
  description: string;
  icon: string;
  acceptedFormats: string[];
  maxSizeMB?: number;
  endpoint: string;
  method?: 'POST';
  extraFields?: React.ReactNode | ((context: {
    file: File | null;
    preview: string | null;
    extraValues: Record<string, string>;
    onChange: (key: string, val: string) => void;
  }) => React.ReactNode);
  canvasContent?: React.ReactNode | ((context: {
    file: File | null;
    preview: string | null;
    result: Record<string, unknown> | null;
    uploading: boolean;
    uploadPercent: number;
    reset: () => void;
  }) => React.ReactNode);
  buildFormData?: (file: File, extra: Record<string, string>) => FormData;
  resultRenderer?: (result: unknown) => React.ReactNode;
  previewType?: 'image' | 'audio' | 'video' | 'text' | 'pdf' | 'none';
  processButtonText?: string;
  topContent?: React.ReactNode;
  engineName?: string;
}

const FileToolPage: React.FC<FileToolPageProps> = ({
  title,
  description,
  icon,
  acceptedFormats,
  maxSizeMB = 50,
  endpoint,
  buildFormData,
  extraFields,
  canvasContent,
  resultRenderer,
  previewType,
  processButtonText,
  topContent,
  engineName: _engineName,
}) => {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [pdfThumb, setPdfThumb] = useState<string | null>(null);
  const [pdfPageCount, setPdfPageCount] = useState<number | null>(null);
  const [isLoadingThumb, setIsLoadingThumb] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [extraValues, setExtraValues] = useState<Record<string, string>>({});
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [isCopied, setIsCopied] = useState(false);
  const [hideGuestBanner, setHideGuestBanner] = useState(false);

  const replaceInputRef = useRef<HTMLInputElement>(null);
  const { isAuthenticated } = useAuthStore();
  const modelTier = useModelTier();

  // ── Rating state ────────────────────────────────────────────────────────────
  const [showRating, setShowRating] = useState(false);

  // Stable guest session ID stored in sessionStorage
  const sessionId = React.useMemo(() => {
    const key = 'docuflow_session_id';
    let sid = sessionStorage.getItem(key);
    if (!sid) {
      sid = `sess_${Math.random().toString(36).slice(2)}_${Date.now()}`;
      sessionStorage.setItem(key, sid);
    }
    return sid;
  }, []);

  // Derive a stable tool key from the endpoint for sessionStorage dedup
  const ratingToolKey = `docuflow_rated_${endpoint.replace(/\//g, '_')}`;

  // ── SSE real-time job progress streaming ───────────────────────────
  useEffect(() => {
    if (!activeJobId) return;
    let sse: EventSource | null = null;
    const token = localStorage.getItem('access_token') || sessionStorage.getItem('access_token');
    const url = `/api/jobs/${activeJobId}/stream-progress${token ? `?token=${encodeURIComponent(token)}` : ''}`;

    try {
      sse = new EventSource(url);

      sse.onmessage = (evt) => {
        try {
          const payload = JSON.parse(evt.data);
          if (typeof payload.progress === 'number') {
            setUploadPercent(Math.round(payload.progress));
          }
          if (payload.done || payload.status === 'completed' || payload.status === 'failed') {
            sse?.close();
            setActiveJobId(null);
            if (payload.status === 'failed') {
              setError(payload.error_message || 'Processing failed on server');
              setUploading(false);
            }
          }
        } catch {
          /* ignore parse errors */
        }
      };

      sse.onerror = () => {
        sse?.close();
        setActiveJobId(null);
      };
    } catch {
      /* EventSource fallback */
    }

    return () => {
      sse?.close();
    };
  }, [activeJobId]);

  // Determine auto-detected media type
  const getFileType = useCallback((f: File | null) => {
    if (!f) return 'none';
    if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) return 'pdf';
    if (f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|tiff?)$/i.test(f.name)) return 'image';
    if (f.type.startsWith('audio/') || /\.(mp3|wav|aac|ogg|flac|m4a|wma|opus)$/i.test(f.name)) return 'audio';
    if (f.type.startsWith('video/') || /\.(mp4|mov|avi|mkv|webm)$/i.test(f.name)) return 'video';
    return 'document';
  }, []);

  const activeFileType = previewType && previewType !== 'none' ? previewType : getFileType(file);

  const { user } = useAuthStore();
  const planKey = (user?.plan || 'free').toLowerCase();
  const planLimitsMap: Record<string, number> = {
    free: 10,
    student: 50,
    pro: 200,
    business: 500,
    enterprise: 1024,
  };
  const effectiveMaxMB = user?.role === 'admin' ? 1024 : (planLimitsMap[planKey] || 10);

  const onDrop = useCallback((accepted: File[]) => {
    const f = accepted[0];
    if (!f) return;

    if (f.size > effectiveMaxMB * 1024 * 1024) {
      const sizeMb = (f.size / (1024 * 1024)).toFixed(1);
      if (planKey === 'enterprise') {
        toast.error(`File size (${sizeMb} MB) exceeds maximum 1 GB limit for Enterprise plan (highest tier).`);
      } else {
        const next = getNextPlan(planKey);
        toast.error(`File too large (${sizeMb} MB). Your ${planKey.toUpperCase()} plan limit is ${effectiveMaxMB} MB. Upgrade to ${next?.name || 'a higher tier'} (${next?.limits.max_file_size_mb || ''} MB) to process larger files.`);
      }
      return;
    }

    setFile(f);
    setResult(null);
    setError(null);
    setUploadPercent(0);
    setPdfThumb(null);
    setPdfPageCount(null);

    const detectedType = getFileType(f);
    const objectUrl = URL.createObjectURL(f);
    setPreview(objectUrl);

    // If PDF, fetch a crisp page 1 preview for the document stage
    if (detectedType === 'pdf') {
      setIsLoadingThumb(true);
      const fd = new FormData();
      fd.append('file', f);
      fd.append('dpi', '110');
      fd.append('max_pages', '1');

      apiClient
        .post('/pdf/render-preview', fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
        .then((res) => {
          if (res.data?.pages?.[0]?.image_data) {
            setPdfThumb(res.data.pages[0].image_data);
          }
          if (res.data?.page_count) {
            setPdfPageCount(res.data.page_count);
          }
        })
        .catch(() => {
          // Keep objectUrl fallback
        })
        .finally(() => {
          setIsLoadingThumb(false);
        });
    }
  }, [maxSizeMB, getFileType]);

  const onDropRejected = useCallback((rejections: any[]) => {
    if (rejections && rejections.length > 0) {
      const first = rejections[0];
      const errors = first.errors?.map((e: any) => e.message).join(', ') || 'Invalid file type or size';
      toast.error(`File cannot be accepted: ${errors}`);
    }
  }, []);

  const location = useLocation();
  useEffect(() => {
    const passedFile = (location.state as { initialFile?: File })?.initialFile;
    if (passedFile && !file) {
      onDrop([passedFile]);
    }
  }, [location.state, onDrop, file]);

  // Faster Access 1: Global Clipboard Paste (Ctrl+V anywhere on page)
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].kind === 'file') {
          const pastedFile = items[i].getAsFile();
          if (pastedFile) {
            onDrop([pastedFile]);
            toast.success(`Loaded ${pastedFile.name} from clipboard!`);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [onDrop]);

  // Faster Access 2: Global Keyboard Shortcuts (Enter to process, Esc to reset)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey || !isInput)) {
        if (file && !uploading && !result) {
          e.preventDefault();
          handleProcess();
        }
      } else if (e.key === 'Escape') {
        if (file && !uploading) {
          reset();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const mimeMap: Record<string, string[]> = {
    pdf: ['application/pdf'],
    png: ['image/png'],
    jpg: ['image/jpeg', 'image/pjpeg', 'image/jpg'],
    jpeg: ['image/jpeg', 'image/pjpeg', 'image/jpg'],
    webp: ['image/webp'],
    gif: ['image/gif'],
    bmp: ['image/bmp', 'image/x-bmp'],
    tiff: ['image/tiff'],
    mp3: ['audio/mpeg', 'audio/mp3', 'audio/x-mp3'],
    wav: ['audio/wav', 'audio/x-wav', 'audio/wave'],
    aac: ['audio/aac', 'audio/x-aac', 'audio/m4a', 'audio/x-m4a'],
    ogg: ['audio/ogg', 'audio/vorbis', 'application/ogg'],
    flac: ['audio/flac', 'audio/x-flac'],
    m4a: ['audio/m4a', 'audio/x-m4a', 'audio/mp4'],
    wma: ['audio/x-ms-wma'],
    opus: ['audio/opus', 'audio/ogg'],
    mp4: ['video/mp4'],
    mov: ['video/quicktime'],
    avi: ['video/x-msvideo'],
    mkv: ['video/x-matroska'],
    webm: ['video/webm'],
    docx: [
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/msword',
      'application/octet-stream',
      'application/x-zip-compressed',
    ],
    doc: ['application/msword', 'application/octet-stream'],
    pptx: [
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.ms-powerpoint',
      'application/octet-stream',
      'application/x-zip-compressed',
    ],
    ppt: ['application/vnd.ms-powerpoint', 'application/octet-stream'],
    xlsx: [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
      'application/octet-stream',
      'application/x-zip-compressed',
    ],
    xls: ['application/vnd.ms-excel', 'application/octet-stream'],
    html: ['text/html', 'text/plain'],
    htm: ['text/html', 'text/plain'],
    txt: ['text/plain'],
    csv: ['text/csv', 'text/plain', 'application/vnd.ms-excel'],
    md: ['text/markdown', 'text/plain'],
  };

  const accept = acceptedFormats.reduce<Record<string, string[]>>((acc, fmt) => {
    const key = fmt.toLowerCase().replace(/^\./, '');
    const mimes = mimeMap[key] || ['application/octet-stream'];
    mimes.forEach((m) => {
      if (!acc[m]) acc[m] = [];
      const ext = `.${key}`;
      if (!acc[m].includes(ext)) {
        acc[m].push(ext);
      }
    });
    return acc;
  }, {});

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    onDropRejected,
    accept,
    maxFiles: 1,
    multiple: false,
  });

  const handleProcess = async () => {
    if (!file) return;

    setUploading(true);
    setError(null);
    setUploadPercent(0);

    try {
      const formData = buildFormData
        ? buildFormData(file, extraValues)
        : (() => {
          const fd = new FormData();
          fd.append('file', file);
          Object.entries(extraValues).forEach(([k, v]) => fd.append(k, v));
          return fd;
        })();

      const { data } = await uploadWithProgress(endpoint, formData, setUploadPercent);

      if (data?.job_id) {
        setActiveJobId(data.job_id);
      }

      setResult(data);

      const alreadyRated = sessionStorage.getItem(ratingToolKey);
      if (!alreadyRated) {
        setTimeout(() => setShowRating(true), 1500);
      }
    } catch (err: unknown) {
      const msg = getUserFriendlyErrorMessage(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  const reset = () => {
    setFile(null);
    setPreview(null);
    setPdfThumb(null);
    setPdfPageCount(null);
    setResult(null);
    setError(null);
    setUploadPercent(0);
    setShowRating(false);
    if (preview) URL.revokeObjectURL(preview);
  };

  const handleRatingDismiss = () => {
    sessionStorage.setItem(ratingToolKey, '1');
    setShowRating(false);
  };

  const handleCopyLink = () => {
    if (!result?.download_url) return;
    const url = getDownloadUrlWithToken(String(result.download_url), String(result.filename || 'download'));
    navigator.clipboard.writeText(url);
    setIsCopied(true);
    toast.success('Download link copied to clipboard!');
    setTimeout(() => setIsCopied(false), 2000);
  };

  const renderExtraFields = () => {
    if (!extraFields) return null;
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between text-xs font-bold text-slate-700 uppercase tracking-wider">
          <span className="flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-brand-600" />
            <span>Parameters & Options</span>
          </span>
        </div>

        <div className="rounded-2xl p-4 bg-slate-50/70 border border-slate-200/80 space-y-4">
          {typeof extraFields === 'function'
            ? (extraFields as any)({
              file,
              preview,
              extraValues,
              onChange: (k: string, v: string) => setExtraValues((prev) => ({ ...prev, [k]: v })),
            })
            : React.Children.map(extraFields as React.ReactNode, (child) => {
              if (React.isValidElement(child)) {
                if (typeof child.type === 'string') {
                  return child;
                }
                const p = child.props as any;
                return React.cloneElement(child as React.ReactElement<any>, {
                  extraValues,
                  onChange: p.onChange || ((k: string, v: string) =>
                    setExtraValues((prev) => ({ ...prev, [k]: v }))),
                  file: p.file !== undefined ? p.file : file,
                  preview: p.preview !== undefined ? p.preview : preview,
                });
              }
              return child;
            })}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen pt-20 pb-16 sm:pb-20 px-3 sm:px-4 lg:px-8 relative z-10 text-slate-900 overflow-x-hidden">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* ── 1. FAST-ACCESS TOP COMMAND BAR ────────────────────────────────────── */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200/80">
          <div className="flex items-center gap-3">
            <BackToToolsButton />
            <div className="h-5 w-px bg-slate-200 hidden sm:block" />
            <div className="flex items-center gap-2 text-xs font-mono text-slate-500">
              <span className="font-semibold text-slate-700">{title}</span>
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
              <kbd className="bg-white px-1.5 py-0.5 rounded border border-slate-300 shadow-2xs font-semibold text-slate-700">Esc</kbd>
              <span>Reset</span>
            </div>

            {/* Model Tier Badge */}
            <div
              className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full border shadow-2xs ${modelTier.isAdmin
                ? 'bg-amber-50 text-amber-700 border-amber-200'
                : 'bg-brand-50 text-brand-700 border-brand-200'
                }`}
              id="tool-model-badge"
            >
              {modelTier.isAdmin ? (
                <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-brand-600" />
              )}
              <span>{modelTier.isAdmin ? `Advanced • ${modelTier.renderDpi} DPI` : 'ConvertX Engine • Smart'}</span>
            </div>
          </div>
        </div>

        {/* ── 2. NON-INTRUSIVE SLIM GUEST BANNER ─────────────────────────────────── */}
        {!isAuthenticated && !hideGuestBanner && (
          <div className="rounded-xl px-4 py-2.5 bg-gradient-to-r from-blue-50/90 via-indigo-50/70 to-slate-50 border border-blue-200/80 flex items-center justify-between gap-3 text-xs sm:text-sm text-slate-700 shadow-2xs">
            <div className="flex items-center gap-2 min-w-0">
              <Info className="w-4 h-4 text-blue-600 flex-shrink-0" />
              <p className="truncate">
                <span className="font-semibold text-slate-900">Guest Mode:</span> Files are processed privately. {' '}
                <Link to="/login" className="font-bold text-blue-600 hover:underline">Login</Link> or{' '}
                <Link to="/register" className="font-bold text-blue-600 hover:underline">Create Account</Link> to save to dashboard history.
              </p>
            </div>
            <button
              onClick={() => setHideGuestBanner(true)}
              className="text-slate-400 hover:text-slate-600 p-1 rounded-md hover:bg-slate-200/60 transition-colors cursor-pointer"
              title="Dismiss banner"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Optional Top Content (e.g. Conversion Mode Switcher) */}
        {topContent && <div>{topContent}</div>}

        {/* ── 3. DYNAMIC WORKBENCH (CENTERED INITIAL DROPZONE OR HORIZONTAL STUDIO) ── */}
        {!file ? (
          <ToolDropZone
            title={title}
            description={description}
            icon={icon}
            acceptedFormats={acceptedFormats}
            maxSizeMB={effectiveMaxMB}
            getRootProps={getRootProps}
            getInputProps={getInputProps}
            isDragActive={isDragActive}
          />
        ) : (
          /* ── 3B. HORIZONTAL 2-COLUMN STUDIO WORKBENCH (FILE LOADED) ── */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">

            {/* LEFT COLUMN (CANVAS & DOCUMENT STAGE) */}
            <ToolPreviewStage
              file={file}
              preview={preview}
              activeFileType={activeFileType}
              pdfThumb={pdfThumb}
              pdfPageCount={pdfPageCount}
              isLoadingThumb={isLoadingThumb}
              replaceInputRef={replaceInputRef}
              acceptedMimeTypes={Object.keys(accept).join(',')}
              onReplaceFile={(e) => {
                if (e.target.files && e.target.files[0]) {
                  onDrop([e.target.files[0]]);
                }
              }}
              onClear={reset}
              canvasContent={canvasContent}
              canvasContext={{
                file,
                preview,
                result,
                uploading,
                uploadPercent,
                reset,
              }}
            />

            {/* ══════════════════════════════════════════════════════════════════════
                RIGHT COLUMN (CONTROL DECK & ACTION CONSOLE) — Equal 50% Width on Desktop
            ══════════════════════════════════════════════════════════════════════ */}
            <div className="lg:col-span-6 xl:col-span-6">
              <div className="sticky top-24 space-y-5">

                {/* Tool Parameters & Action Card */}
                <div className="rounded-3xl bg-white border border-slate-200/90 shadow-xl p-6 sm:p-7 space-y-6">

                  {/* 1. Tool Identity Header */}
                  <div className="flex items-start gap-3.5 pb-4 border-b border-slate-100">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-brand-50 to-indigo-50 border border-brand-100 flex items-center justify-center text-2xl flex-shrink-0 shadow-2xs">
                      {icon}
                    </div>
                    <div className="min-w-0">
                      <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-tight">{title}</h1>
                      <p className="text-slate-500 text-xs mt-0.5 line-clamp-2">{description}</p>
                    </div>
                  </div>

                  {/* 2. Tool Options & Settings (extraFields) */}
                  {!result && renderExtraFields()}

                  {/* 3. Primary Execution Controls & State */}
                  {!result && (
                    <ToolExecutionControls
                      file={file}
                      uploading={uploading}
                      uploadPercent={uploadPercent}
                      processButtonText={processButtonText}
                      defaultButtonText={title.replace(/Studio|Tool|Engine/gi, '').trim() || 'Execute'}
                      onProcess={handleProcess}
                      error={error}
                    />
                  )}

                  {/* 4. Complete Result & Download Deck */}
                  {result && (
                    <ToolResultCard
                      result={result}
                      resultRenderer={resultRenderer}
                      onCopyLink={handleCopyLink}
                      isCopied={isCopied}
                      onReset={reset}
                    />
                  )}

                  {/* Footer Security Guarantee */}
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400 font-mono">
                    <span className="flex items-center gap-1">
                      <Lock className="w-3 h-3 text-slate-400" />
                      <span>256-bit SSL Encrypted</span>
                    </span>
                    <span>Zero-Retention Policy</span>
                  </div>
                </div>

                {/* ── Rating Modal ── */}
                <AnimatePresence>
                  {showRating && result && (
                    <div className="pt-2">
                      <RatingModal
                        toolType={endpoint.replace(/\//g, '_').replace(/^_api_/, '')}
                        category={
                          endpoint.includes('pdf')
                            ? 'pdf'
                            : endpoint.includes('audio')
                              ? 'audio'
                              : endpoint.includes('video')
                                ? 'video'
                                : endpoint.includes('image')
                                  ? 'image'
                                  : undefined
                        }
                        sessionId={sessionId}
                        onDismiss={handleRatingDismiss}
                      />
                    </div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// ------------------------------ Re-export barrel ------------------------------
// Tool components have been split into focused domain files for maintainability.
// These re-exports keep all existing imports in App.tsx working unchanged.

export {
  PDFCompressTool, PDFConvertTool, PDFProtectTool, PDFUnlockTool,
  PDFExtractPagesTool, PDFRemovePagesTool, PDFAddPagesTool, PDFAddPageNumbersTool,
  PDFSplitTool, PDFRotateTool, PDFWatermarkTool, PDFRepairTool,
  PDFCropTool
} from './pdf/PdfTools';

export { MP3CutterTool, AudioConverterTool, AudioCompressTool } from './audio/AudioTools';

export {
  ImageCropTool, ImageCompressorTool, ImageConverterTool,
  ImageResizeTool, ImageRotateTool
} from './image/ImageTools';

export { VideoCutterTool, VideoToMP3Tool, VideoCompressTool } from './video/VideoTools';

export default FileToolPage;
