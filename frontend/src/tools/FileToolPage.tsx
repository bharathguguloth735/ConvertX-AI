import React, { useState, useCallback, useEffect, useRef } from 'react';
import { useDropzone } from 'react-dropzone';
import { AnimatePresence } from 'framer-motion';
import {
  X, Lock, ShieldCheck, Sliders
} from 'lucide-react';
import { uploadWithProgress, getUserFriendlyErrorMessage } from '@/api/client';
import apiClient from '@/api/client';
import { useLocation } from 'react-router-dom';
import { useAuthStore } from '@/store/authStore';
import { buildApiUrl, buildApiWsUrl } from '@/utils/apiUrls';
import { useCopyDownloadLink } from '@/hooks/useCopyDownloadLink';
import { useModelTier } from '@/utils/modelTier';
import RatingModal from '@/components/RatingModal';
import BackToToolsButton from '@/components/BackToToolsButton';
import { useTranslation } from 'react-i18next';
import { ToolDropZone } from './common/ToolDropZone';
import { GuestModeBanner } from './common/GuestModeBanner';
import { ToolPreviewStage } from './common/ToolPreviewStage';
import { ToolExecutionControls } from './common/ToolExecutionControls';
import { ToolResultCard } from './common/ToolResultCard';
import { CustomOutputNameField, buildFinalFilename } from './common/CustomOutputNameField';
import { inspectPDFLocally } from '@/utils/clientPdfEngine';
import { getNextPlan, ALL_TOOLS } from '@/utils/tools';
import { useMaintenanceStore } from '@/store/maintenanceStore';
import { ToolMaintenanceNotice } from '@/components/ToolMaintenanceNotice';
import { findToolForPath } from '@/components/MaintenanceGatekeeper';
import { SeoHead } from '@/components/SeoHead';
import { useToolKeyboardAndPaste } from '@/hooks/useToolKeyboardAndPaste';

export interface FileToolPageProps {
  title: string;
  description: string;
  icon: string;
  acceptedFormats: string[];
  maxSizeMB?: number;
  endpoint: string;
  outputExtension?: string;
  method?: 'POST';
  extraFields?: React.ReactNode | ((context: {
    file: File | null;
    preview: string | null;
    pdfPageCount: number | null;
    extraValues: Record<string, string>;
    onChange: (key: string, val: string) => void;
  }) => React.ReactNode);
  canvasContent?: React.ReactNode | ((context: {
    file: File | null;
    preview: string | null;
    pdfPageCount: number | null;
    pdfThumb: string | null;
    isLoadingThumb: boolean;
    result: Record<string, unknown> | null;
    uploading: boolean;
    uploadPercent: number;
    reset: () => void;
  }) => React.ReactNode);
  buildFormData?: (file: File, extra: Record<string, string>) => FormData;
  validateBeforeProcess?: (file: File, extra: Record<string, string>) => string | null;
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
  maxSizeMB: _maxSizeMB = 50,
  endpoint,
  outputExtension,
  buildFormData,
  validateBeforeProcess,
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
  const [pdfPages, setPdfPages] = useState<Record<number, string>>({});
  const [currentPreviewPage, setCurrentPreviewPage] = useState<number>(1);
  const [previewFileId, setPreviewFileId] = useState<string | null>(null);
  const [pdfPageCount, setPdfPageCount] = useState<number | null>(null);
  const [isLoadingThumb, setIsLoadingThumb] = useState(false);
  const [isLoadingPage, setIsLoadingPage] = useState(false);
  const [isInputVideoModalOpen, setIsInputVideoModalOpen] = useState(false);
  const [isResultVideoModalOpen, setIsResultVideoModalOpen] = useState(false);
  const previewRequestIdRef = useRef(0);
  const [uploading, setUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [extraValues, setExtraValues] = useState<Record<string, string>>({});
  const [customFilename, setCustomFilename] = useState<string>('');
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const { isCopied, isCopyingLink, readyShareUrl, copyDownloadLink, resetCopyState } = useCopyDownloadLink();
  const [hideGuestBanner, setHideGuestBanner] = useState(false);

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

  // Compute clean target extension
  const targetExt = React.useMemo(() => {
    if (outputExtension) return outputExtension.toLowerCase().replace(/^\./, '').trim();
    if (extraValues.target_format) return extraValues.target_format.toLowerCase().replace(/^\./, '').trim();
    if (extraValues.format) return extraValues.format.toLowerCase().replace(/^\./, '').trim();
    const ep = endpoint.toLowerCase();
    if (ep.includes('/to-word') || ep.includes('/to-docx')) return 'docx';
    if (ep.includes('/to-pptx')) return 'pptx';
    if (ep.includes('/to-excel') || ep.includes('/to-xlsx')) return 'xlsx';
    if (ep.includes('/to-images') || ep.includes('/to-png')) return 'zip';
    if (ep.includes('/to-text') || ep.includes('/to-txt')) return 'txt';
    if (ep.includes('/to-markdown') || ep.includes('/to-md')) return 'md';
    if (ep.includes('/audio/to-mp3') || ep.includes('/cutter')) return 'mp3';
    if (ep.includes('/video/to-mp3')) return 'mp3';
    if (ep.includes('/pdf')) return 'pdf';
    if (file) return file.name.split('.').pop()?.toLowerCase() || 'pdf';
    return 'pdf';
  }, [outputExtension, extraValues, endpoint, file]);

  // Compute smart fallback filename
  const defaultOutputName = React.useMemo(() => {
    if (!file) return `document.${targetExt}`;
    const base = file.name.replace(/\.[^/.]+$/, '');
    return `${base}.${targetExt}`;
  }, [file, targetExt]);

  const replaceInputRef = useRef<HTMLInputElement>(null);
  const { isAuthenticated } = useAuthStore();
  const modelTier = useModelTier();

  // ── Rating state ────────────────────────────────────────────────────────────
  const [showRating, setShowRating] = useState(false);

  // Stable guest session ID stored in sessionStorage
  const sessionId = React.useMemo(() => {
    const key = 'convertxai_session_id';
    let sid = sessionStorage.getItem(key);
    if (!sid) {
      sid = `sess_${Math.random().toString(36).slice(2)}_${Date.now()}`;
      sessionStorage.setItem(key, sid);
    }
    return sid;
  }, []);

  // Derive a stable tool key from the endpoint for sessionStorage dedup
  const ratingToolKey = `convertxai_rated_${endpoint.replace(/\//g, '_')}`;

  // ── WebSocket / SSE real-time job progress streaming ───────────────────────────
  useEffect(() => {
    if (!activeJobId) return;
    let sse: EventSource | null = null;
    let ws: WebSocket | null = null;
    let active = true;
    const token = localStorage.getItem('access_token') || sessionStorage.getItem('access_token');

    const handlePayload = (payload: any) => {
      if (!active) return;
      if (typeof payload.progress === 'number') {
        setUploadPercent(Math.round(payload.progress));
      }
      if (payload.done || payload.status === 'completed' || payload.status === 'failed') {
        cleanup();
        setActiveJobId(null);
        if (payload.status === 'failed') {
          setError(payload.error_message || 'Processing failed on server');
          setUploading(false);
        }
      }
    };

    const cleanup = () => {
      active = false;
      if (ws) {
        try { ws.close(); } catch { /* noop */ }
        ws = null;
      }
      if (sse) {
        try { sse.close(); } catch { /* noop */ }
        sse = null;
      }
    };

    const fallbackToSSE = () => {
      if (!active || sse) return;
      const url = buildApiUrl(`/jobs/${activeJobId}/stream-progress${token ? `?token=${encodeURIComponent(token)}` : ''}`);
      try {
        sse = new EventSource(url);
        sse.onmessage = (evt) => {
          try {
            handlePayload(JSON.parse(evt.data));
          } catch {
            /* ignore parse errors */
          }
        };
        sse.onerror = () => {
          cleanup();
          setActiveJobId(null);
        };
      } catch {
        cleanup();
      }
    };

    // Attempt WebSocket connection for instant zero-latency push updates
    try {
      const wsUrl = buildApiWsUrl(`/jobs/ws/${activeJobId}${token ? `?token=${encodeURIComponent(token)}` : ''}`);
      ws = new WebSocket(wsUrl);
      ws.onmessage = (evt) => {
        try {
          handlePayload(JSON.parse(evt.data));
        } catch {
          /* ignore */
        }
      };
      ws.onerror = () => {
        fallbackToSSE();
      };
      ws.onclose = (evt) => {
        if (active && evt.code !== 1000) {
          fallbackToSSE();
        }
      };
    } catch {
      fallbackToSSE();
    }

    return cleanup;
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
        setError(`File size (${sizeMb} MB) exceeds maximum 1 GB limit for Enterprise plan (highest tier).`);
      } else {
        const next = getNextPlan(planKey);
        setError(`File too large (${sizeMb} MB). Your ${planKey.toUpperCase()} plan limit is ${effectiveMaxMB} MB. Upgrade to ${next?.name || 'a higher tier'} (${next?.limits.max_file_size_mb || ''} MB) to process larger files.`);
      }
      return;
    }

    setFile(f);
    setResult(null);
    setError(null);
    setUploadPercent(0);
    setPdfThumb(null);
    setPdfPages({});
    setCurrentPreviewPage(1);
    setPreviewFileId(null);
    setPdfPageCount(null);
    setIsLoadingPage(false);
    setIsInputVideoModalOpen(false);
    setIsResultVideoModalOpen(false);
    setCustomFilename(`${f.name.replace(/\.[^/.]+$/, '')}.${targetExt}`);

    const detectedType = getFileType(f);
    const objectUrl = URL.createObjectURL(f);
    setPreview(objectUrl);

    // If PDF, inspect total page count locally immediately and fetch multi-page previews
    if (detectedType === 'pdf') {
      const reqId = ++previewRequestIdRef.current;
      void inspectPDFLocally(f)
        .then((meta) => {
          if (previewRequestIdRef.current !== reqId) return;
          if (meta && meta.pageCount > 0) {
            setPdfPageCount((prev) => (prev && prev > meta.pageCount ? prev : meta.pageCount));
          }
        })
        .catch(() => {
          // Ignore local inspect failures on malformed/mock PDFs
        });

      setIsLoadingThumb(true);
      const fd = new FormData();
      fd.append('file', f);
      fd.append('dpi', '110');
      fd.append('start_page', '1');
      fd.append('max_pages', '10');
      fd.append('include_text_data', 'false');

      apiClient
        .post('/pdf/render-preview', fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
        .then((res) => {
          if (previewRequestIdRef.current !== reqId) return;
          const returnedPages: Array<{ page_number?: number; image_data?: string }> = Array.isArray(res.data?.pages)
            ? res.data.pages
            : [];
          const mapped: Record<number, string> = {};
          returnedPages.forEach((p, idx) => {
            const pgNum = p.page_number || idx + 1;
            if (p.image_data) mapped[pgNum] = p.image_data;
          });
          if (Object.keys(mapped).length > 0) {
            setPdfPages(mapped);
            setPdfThumb(mapped[1] || returnedPages[0]?.image_data || null);
          }
          if (res.data?.file_id) {
            setPreviewFileId(String(res.data.file_id));
          }
          if (res.data?.page_count) {
            setPdfPageCount((prev) =>
              prev && prev > res.data.page_count ? prev : res.data.page_count
            );
          }
        })
        .catch(() => {
          // Keep objectUrl fallback
        })
        .finally(() => {
          if (previewRequestIdRef.current === reqId) {
            setIsLoadingThumb(false);
          }
        });
    }
  }, [effectiveMaxMB, getFileType, planKey, targetExt]);

  const fetchPreviewPageChunk = useCallback((startPage: number, maxPages = 10) => {
    if (!file) return;
    const reqId = previewRequestIdRef.current;
    setIsLoadingPage(true);

    const fd = new FormData();
    if (previewFileId) {
      fd.append('file_id', previewFileId);
    } else {
      fd.append('file', file);
    }
    fd.append('dpi', '110');
    fd.append('start_page', String(Math.max(1, startPage)));
    fd.append('max_pages', String(maxPages));
    fd.append('include_text_data', 'false');

    apiClient
      .post('/pdf/render-preview', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((res) => {
        if (previewRequestIdRef.current !== reqId) return;
        const returnedPages: Array<{ page_number?: number; image_data?: string }> = Array.isArray(res.data?.pages)
          ? res.data.pages
          : [];
        if (returnedPages.length > 0) {
          setPdfPages((prev) => {
            const next = { ...prev };
            returnedPages.forEach((p, idx) => {
              const pgNum = p.page_number || startPage + idx;
              if (p.image_data) next[pgNum] = p.image_data;
            });
            return next;
          });
        }
        if (res.data?.file_id && !previewFileId) {
          setPreviewFileId(String(res.data.file_id));
        }
      })
      .catch(() => {
        // Keep iframe fallback
      })
      .finally(() => {
        if (previewRequestIdRef.current === reqId) {
          setIsLoadingPage(false);
        }
      });
  }, [file, previewFileId]);

  const handlePreviewPageChange = useCallback((targetPage: number) => {
    const total = Math.max(pdfPageCount || 1, Object.keys(pdfPages).length || 1);
    const clamped = Math.min(Math.max(1, targetPage), total);
    setCurrentPreviewPage(clamped);
    if (!pdfPages[clamped] && file) {
      const chunkStart = Math.max(1, Math.floor((clamped - 1) / 10) * 10 + 1);
      fetchPreviewPageChunk(chunkStart, 10);
    }
  }, [pdfPageCount, pdfPages, file, fetchPreviewPageChunk]);

  const onDropRejected = useCallback((rejections: any[]) => {
    if (rejections && rejections.length > 0) {
      const first = rejections[0];
      const errors = first.errors?.map((e: any) => e.message).join(', ') || 'Invalid file type or size';
      setError(`File cannot be accepted: ${errors}`);
    }
  }, []);

  const location = useLocation();
  useEffect(() => {
    const passedFile = (location.state as { initialFile?: File; incomingFile?: File })?.initialFile || (location.state as any)?.incomingFile;
    if (passedFile && !file) {
      onDrop([passedFile]);
      const curState = window.history.state;
      if (curState && typeof curState === 'object') {
        window.history.replaceState(
          {
            ...curState,
            usr: {
              ...(curState.usr || {}),
              initialFile: undefined,
              incomingFile: undefined,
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
  }, [location.state, onDrop, file]);

  const isAnyVideoModalOpen = isInputVideoModalOpen || isResultVideoModalOpen;

  // Faster Access: Global Ctrl+V Paste, Enter Execution & Esc Reset
  useToolKeyboardAndPaste({
    acceptExtensions: acceptedFormats,
    multiple: false,
    onPasteFiles: onDrop,
    pasteToastLabel: title,
    unsupportedPasteMessage: `Please paste a supported file format (${acceptedFormats.map((f) => f.toUpperCase()).join(', ')}).`,
    onSubmit: () => handleProcess(),
    canSubmit: Boolean(file && !uploading && !result && !isAnyVideoModalOpen),
    onEscape: () => {
      if (isResultVideoModalOpen) {
        setIsResultVideoModalOpen(false);
        return;
      }
      if (isInputVideoModalOpen) {
        setIsInputVideoModalOpen(false);
        return;
      }
      reset();
    },
    canEscape: Boolean(isAnyVideoModalOpen || (file && !uploading)),
    allowEscapeInDialog: isAnyVideoModalOpen,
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

    if (validateBeforeProcess) {
      const validationMsg = validateBeforeProcess(file, extraValues);
      if (validationMsg) {
        setError(validationMsg);
        return;
      }
    }

    setUploading(true);
    setError(null);
    setUploadPercent(0);

    try {
      const finalName = buildFinalFilename(customFilename, defaultOutputName, targetExt);
      const formData = buildFormData
        ? buildFormData(file, extraValues)
        : (() => {
          const fd = new FormData();
          fd.append('file', file);
          Object.entries(extraValues).forEach(([k, v]) => fd.append(k, v));
          return fd;
        })();

      if (!formData.has('custom_filename')) {
        formData.append('custom_filename', finalName);
      }

      const { data } = await uploadWithProgress(endpoint, formData, setUploadPercent);

      if (data?.job_id) {
        setActiveJobId(data.job_id);
      }

      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      setResult(data);

      const alreadyRated = sessionStorage.getItem(ratingToolKey);
      if (!alreadyRated) {
        setTimeout(() => setShowRating(true), 1500);
      }
    } catch (err: unknown) {
      const msg = getUserFriendlyErrorMessage(err);
      setError(msg);
    } finally {
      setUploading(false);
    }
  };

  const reset = () => {
    previewRequestIdRef.current += 1;
    setFile(null);
    setPreview(null);
    setPdfThumb(null);
    setPdfPages({});
    setCurrentPreviewPage(1);
    setPreviewFileId(null);
    setPdfPageCount(null);
    setIsLoadingThumb(false);
    setIsLoadingPage(false);
    setResult(null);
    setError(null);
    setUploadPercent(0);
    setShowRating(false);
    setIsInputVideoModalOpen(false);
    setIsResultVideoModalOpen(false);
    setCustomFilename('');
    resetCopyState();
    if (preview) URL.revokeObjectURL(preview);
  };

  const handleRatingDismiss = () => {
    sessionStorage.setItem(ratingToolKey, '1');
    setShowRating(false);
  };

  const handleCopyLink = () => {
    if (!result?.download_url) return;
    const preferredName = customFilename.trim()
      ? buildFinalFilename(customFilename, String(result.filename || defaultOutputName), targetExt)
      : String(result.filename || defaultOutputName || 'download');
    void copyDownloadLink({
      downloadUrl: String(result.download_url),
      filename: preferredName,
      outputFileId: typeof result.output_file_id === 'string' ? result.output_file_id : undefined,
    });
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
              pdfPageCount,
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

  const { isToolInMaintenance, getToolMaintenanceInfo } = useMaintenanceStore();
  const { t } = useTranslation();
  const pathParts = location.pathname.replace('/tools/', '').split('/').filter(Boolean);
  const inferredToolId = pathParts.join('-');

  const toolEntry = React.useMemo(() => {
    return (
      findToolForPath(location.pathname, location.search) ||
      ALL_TOOLS.find(
        (item) =>
          item.id === inferredToolId ||
          item.route === location.pathname ||
          item.title.toLowerCase() === title.toLowerCase()
      )
    );
  }, [inferredToolId, location.pathname, location.search, title]);

  const resolvedToolId = toolEntry?.id || inferredToolId;

  const displayTitle = toolEntry
    ? t(`toolsCatalog.${toolEntry.id}.title`, title)
    : t(`toolsCatalog.${inferredToolId}.title`, title);

  const displayDescription = toolEntry
    ? t(`toolsCatalog.${toolEntry.id}.desc`, description)
    : t(`toolsCatalog.${inferredToolId}.desc`, description);

  const isMaintenance = isToolInMaintenance(inferredToolId) || isToolInMaintenance(title.toLowerCase());

  if (isMaintenance) {
    const info = getToolMaintenanceInfo(inferredToolId);
    return (
      <div className="pt-[66px] sm:pt-[72px] pb-4 sm:pb-6 px-4 relative z-10">
        <ToolMaintenanceNotice
          toolName={displayTitle}
          reason={info.reason}
          eta={info.eta}
        />
      </div>
    );
  }

  return (
    <div className="pt-[66px] sm:pt-[72px] pb-4 sm:pb-6 px-3 sm:px-4 lg:px-8 relative z-10 text-slate-900 dark:text-slate-100 overflow-x-hidden">
      <SeoHead
        title={displayTitle}
        description={displayDescription}
        toolId={resolvedToolId}
        canonicalPath={location.pathname}
      />
      <div className="max-w-7xl mx-auto space-y-2.5 sm:space-y-3">
        {/* ── 1. FAST-ACCESS TOP COMMAND BAR ────────────────────────────────────── */}
        <div className="flex items-center justify-between gap-2.5 sm:gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <BackToToolsButton
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white text-xs sm:text-sm font-semibold transition-all shadow-2xs border border-slate-200/80 dark:border-slate-700/80 whitespace-nowrap shrink-0"
            />
            <div className="h-4 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block" />
            <div className="hidden sm:flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <span className="font-bold text-slate-800 dark:text-slate-200">{displayTitle}</span>
              <span>•</span>
              <span className="text-slate-400 dark:text-slate-500">ConvertXAI Studio</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Keyboard shortcut hint */}
            <div className="hidden md:flex items-center gap-1.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-1 rounded-lg">
              <span>{t('common.shortcuts', 'Shortcuts:')}</span>
              <kbd className="bg-white dark:bg-slate-700 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-600 shadow-2xs font-semibold text-slate-700 dark:text-slate-200">Enter ↵</kbd>
              <span>{t('common.run', 'Run')}</span>
              <kbd className="bg-white dark:bg-slate-700 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-600 shadow-2xs font-semibold text-slate-700 dark:text-slate-200">Esc</kbd>
              <span>{t('common.reset', 'Reset')}</span>
            </div>

            {/* Model Tier Badge */}
            <div
              className={`flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold px-2.5 sm:px-3 py-1 rounded-full border shadow-2xs whitespace-nowrap shrink-0 ${modelTier.isAdmin
                ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                : 'bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 border-brand-200 dark:border-brand-800'
                }`}
              id="tool-model-badge"
            >
              {modelTier.isAdmin ? (
                <ShieldCheck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              ) : null}
              <span className="sm:hidden">{modelTier.isAdmin ? `Pro • ${modelTier.renderDpi} DPI` : 'Smart Engine'}</span>
              <span className="hidden sm:inline">{modelTier.isAdmin ? `Advanced • ${modelTier.renderDpi} DPI` : 'ConvertX Engine • Smart'}</span>
            </div>
          </div>
        </div>

        {/* ── 2. NON-INTRUSIVE SLIM GUEST BANNER ─────────────────────────────────── */}
        {!isAuthenticated && !hideGuestBanner && (
          <GuestModeBanner onDismiss={() => setHideGuestBanner(true)} />
        )}

        {/* Optional Top Content (e.g. Conversion Mode Switcher) */}
        {topContent && <div>{topContent}</div>}

        {/* ── 3. DYNAMIC WORKBENCH (CENTERED INITIAL DROPZONE OR HORIZONTAL STUDIO) ── */}
        {!file && error && (
          <div className="mb-4 p-4 rounded-2xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-sm font-semibold flex items-center justify-between shadow-2xs">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="text-red-400 hover:text-red-700 p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        {!file ? (
          <ToolDropZone
            title={displayTitle}
            description={displayDescription}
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
              pdfPages={pdfPages}
              currentPage={currentPreviewPage}
              onPageChange={handlePreviewPageChange}
              isLoadingPage={isLoadingPage}
              onRequestPageRange={fetchPreviewPageChunk}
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
              isVideoPreviewOpen={isInputVideoModalOpen}
              onVideoPreviewOpenChange={setIsInputVideoModalOpen}
              canvasContent={canvasContent}
              canvasContext={{
                file,
                preview,
                pdfPageCount,
                pdfThumb,
                pdfPages,
                currentPage: currentPreviewPage,
                onPageChange: handlePreviewPageChange,
                isLoadingThumb,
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
              <div className="sticky top-20 space-y-4">

                {/* Tool Parameters & Action Card */}
                <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xl p-4 sm:p-5 space-y-3">

                  {/* 1. Tool Identity Header */}
                  <div className="flex items-start gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-brand-50 to-indigo-50 dark:from-brand-950/60 dark:to-indigo-950/40 border border-brand-100 dark:border-slate-700 flex items-center justify-center text-2xl flex-shrink-0 shadow-2xs">
                      {icon}
                    </div>
                    <div className="min-w-0">
                      <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight leading-tight">{displayTitle}</h1>
                      <p className="text-slate-500 dark:text-slate-400 text-xs mt-0.5 line-clamp-2">{displayDescription}</p>
                    </div>
                  </div>

                  {/* 2. Tool Options & Settings (extraFields) */}
                  {!result && renderExtraFields()}

                  {/* 2B. Custom Output Filename */}
                  {!result && (
                    <CustomOutputNameField
                      value={customFilename}
                      onChange={setCustomFilename}
                      extension={targetExt}
                      defaultName={defaultOutputName}
                      placeholder={defaultOutputName}
                      onResetDefault={() => setCustomFilename(defaultOutputName)}
                    />
                  )}

                  {/* 3. Primary Execution Controls & State */}
                  {!result && (
                    <ToolExecutionControls
                      file={file}
                      uploading={uploading}
                      uploadPercent={uploadPercent}
                      processButtonText={processButtonText}
                      defaultButtonText={displayTitle.replace(/Studio|Tool|Engine/gi, '').trim() || t('common.convertNow', 'Convert Now')}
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
                      isCopyingLink={isCopyingLink}
                      readyShareUrl={readyShareUrl}
                      onReset={reset}
                      customFilename={customFilename}
                      targetExtension={targetExt}
                      showSecurityFooter={false}
                      toolId={resolvedToolId}
                      toolName={displayTitle}
                      isVideoPreviewOpen={isResultVideoModalOpen}
                      onVideoPreviewOpenChange={setIsResultVideoModalOpen}
                    />
                  )}

                  {/* Footer Security Guarantee (single unified footer) */}
                  <div
                    data-testid="file-tool-security-footer"
                    className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap text-[11px] text-slate-400 font-mono"
                  >
                    <span className="flex items-center gap-1">
                      <Lock className="w-3 h-3 text-slate-400 shrink-0" />
                      <span>{t('toolDetails.ssl256Encrypted', '256-bit SSL Encrypted')}</span>
                    </span>
                    <span>{t('toolDetails.zeroRetentionPolicy', 'Zero-Retention Policy')}</span>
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
