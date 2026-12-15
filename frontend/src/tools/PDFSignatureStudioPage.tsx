import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { useDropzone } from 'react-dropzone';
import apiClient from '@/api/client';
import toast from 'react-hot-toast';
import { downloadFile } from '@/utils/downloadHelper';
import { useToolSubscriptionGate } from '@/hooks/useToolSubscriptionGate';
import { useToolKeyboardAndPaste } from '@/hooks/useToolKeyboardAndPaste';

import {
  TextSpan,
  PlacedElement,
  PagePreview,
  ActiveToolMode,
  PDFSignatureStudioPageProps,
} from './signature/types';
import { SignatureCreationModal } from './signature/SignatureCreationModal';
import { DownloadSuccessDialog } from './signature/DownloadSuccessDialog';
import { StudioDropZone } from './signature/StudioDropZone';
import { GuestModeBanner } from './common/GuestModeBanner';
import { StudioActionBar } from './signature/StudioActionBar';
import { FindReplaceDrawer } from './signature/FindReplaceDrawer';
import { ContextualPropertiesBar } from './signature/ContextualPropertiesBar';
import { ZoomNavigationPill } from './signature/ZoomNavigationPill';
import { DocumentCanvas } from './signature/DocumentCanvas';
import { ThumbnailStrip } from './signature/ThumbnailStrip';

export type { TextSpan, PlacedElement, PagePreview, ActiveToolMode, PDFSignatureStudioPageProps };

export const PDFSignatureStudioPage: React.FC<PDFSignatureStudioPageProps> = ({ defaultMode = 'edit_text' }) => {
  const gate = useToolSubscriptionGate('pdf-edit', 'Edit PDF');
  // Document state
  const [file, setFile] = useState<File | null>(null);
  const [fileId, setFileId] = useState<string | null>(null);
  const [pages, setPages] = useState<PagePreview[]>([]);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [elements, setElements] = useState<PlacedElement[]>([]);
  const [history, setHistory] = useState<PlacedElement[][]>([]);
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [activeTool, setActiveTool] = useState<ActiveToolMode>(defaultMode);
  const [granularity, setGranularity] = useState<'word' | 'line'>('word');

  // Find & Replace State
  const [showFindReplace, setShowFindReplace] = useState<boolean>(false);
  const [findQuery, setFindQuery] = useState<string>('');
  const [replaceQuery, setReplaceQuery] = useState<string>('');

  // Canvas Viewport State
  const [zoom, setZoom] = useState<number>(1.0);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [downloadResult, setDownloadResult] = useState<{
    download_url: string;
    filename: string;
    size: number;
  } | null>(null);

  // Signature Modal State
  const [showSigModal, setShowSigModal] = useState<boolean>(false);
  const [pendingSigCoords, setPendingSigCoords] = useState<{ x: number; y: number } | null>(null);
  const [sigMode, setSigMode] = useState<'draw' | 'type' | 'upload'>('draw');
  const [typedName, setTypedName] = useState<string>('Alex Morgan');
  const [typedFont, setTypedFont] = useState<'cursive' | 'dancing' | 'calligraphy' | 'handwriting'>('cursive');
  const [inkColor, setInkColor] = useState<string>('#0f172a');
  const [strokeWidth, setStrokeWidth] = useState<number>(2.5);
  const [uploadedSigUrl, setUploadedSigUrl] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawingRef = useRef<boolean>(false);
  const pageContainerRef = useRef<HTMLDivElement>(null);

  const computeFitZoom = useCallback((docPageWidth: number) => {
    if (typeof window === 'undefined' || !docPageWidth) return 1.0;
    const horizontalPadding = window.innerWidth < 768 ? 28 : 64;
    const available = Math.max(260, window.innerWidth - horizontalPadding);
    if (available >= docPageWidth) return 1.0;
    return Math.max(0.42, Math.min(1.0, Number((available / docPageWidth).toFixed(2))));
  }, []);

  // Save history snapshot for Undo
  const pushHistory = useCallback(
    (newElements: PlacedElement[]) => {
      setHistory((prev) => [...prev.slice(-15), elements]);
      setElements(newElements);
    },
    [elements]
  );

  const handleUndo = useCallback(() => {
    if (history.length === 0) {
      toast('Nothing to undo', { icon: 'ℹ️' });
      return;
    }
    const previous = history[history.length - 1];
    setHistory((prev) => prev.slice(0, -1));
    setElements(previous);
    setSelectedElementId(null);
  }, [history]);

  // ── Document Loading via Dropzone & Clipboard Paste ────────────────────────
  const handlePdfUpload = useCallback(async (selectedFile: File) => {
    if (!selectedFile) return;

    const isPdf =
      selectedFile.type?.toLowerCase().includes('pdf') ||
      /\.pdf$/i.test(selectedFile.name);

    if (!isPdf) {
      toast.error('Please select a valid PDF document (.pdf)');
      return;
    }

    setFile(selectedFile);
    setIsProcessing(true);
    setDownloadResult(null);
    setElements([]);
    setHistory([]);
    setSelectedElementId(null);

    try {
      const fd = new FormData();
      fd.append('file', selectedFile);
      fd.append('dpi', '150'); // Crisp preview rendering

      const { data } = await apiClient.post('/pdf/render-preview', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      if (data.pages && data.pages.length > 0) {
        setPages(data.pages);
        setFileId(data.file_id || null);
        setCurrentPage(1);
        setActiveTool(defaultMode);
        setZoom(computeFitZoom(data.pages[0]?.width || 595.3));
        toast.success(`Loaded ${data.pages.length} page(s). Click or tap any word to edit!`);
      } else {
        toast.error('Unable to parse pages from this PDF.');
        setFile(null);
      }
    } catch (err: any) {
      console.error('Render preview error:', err);
      const detail = err?.response?.data?.detail || err?.message || 'Failed to render PDF preview.';
      toast.error(typeof detail === 'string' ? detail : 'Failed to render PDF preview.');
      setFile(null);
    } finally {
      setIsProcessing(false);
    }
  }, []);

  const location = useLocation();
  useEffect(() => {
    const passed = (location.state as any)?.incomingFile || (location.state as any)?.initialFile;
    if (passed && !file) {
      handlePdfUpload(passed);
      const curState = window.history.state;
      if (curState && typeof curState === 'object') {
        window.history.replaceState(
          {
            ...curState,
            usr: {
              ...(curState.usr || {}),
              initialFile: undefined,
              incomingFile: undefined,
            },
          },
          document.title
        );
      }
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      if (document.documentElement) document.documentElement.scrollTop = 0;
      if (document.body) document.body.scrollTop = 0;
    }
  }, [location.state, handlePdfUpload, file]);

  const onDrop = useCallback(
    (acceptedFiles: File[], fileRejections: any[]) => {
      const all = [
        ...acceptedFiles,
        ...(fileRejections?.map((r: any) => r.file || r) || []),
      ];

      const validPdf = all.find(
        (f: File) =>
          f &&
          (f.type?.toLowerCase().includes('pdf') || /\.pdf$/i.test(f.name))
      );

      if (validPdf) {
        handlePdfUpload(validPdf);
      } else if (all.length > 0) {
        toast.error('Please select a valid PDF file (.pdf)');
      }
    },
    [handlePdfUpload]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf'],
      'application/x-pdf': ['.pdf'],
      'application/acrobat': ['.pdf'],
      'applications/vnd.pdf': ['.pdf'],
      'text/pdf': ['.pdf'],
      'text/x-pdf': ['.pdf'],
    },
    maxFiles: 1,
    multiple: false,
    noClick: false,
    noKeyboard: false,
  });

  // Clipboard Paste (Ctrl+V) PDF Load & Enter to Save/Export PDF via shared hook
  useToolKeyboardAndPaste({
    acceptExtensions: ['pdf'],
    multiple: false,
    onPasteFiles: (pasted) => handlePdfUpload(pasted[0]),
    pasteToastLabel: 'PDF Studio',
    unsupportedPasteMessage: 'Only PDF files can be pasted into PDF Editor & Signature Studio.',
    onSubmit: () => handleSaveAndDownload(),
    canSubmit: Boolean((file || fileId) && !isProcessing && !isExporting && !downloadResult && !showSigModal && !showFindReplace && !selectedElementId),
    submitOnInputEnter: false,
    disabled: showSigModal || showFindReplace,
  });

  // Keyboard Shortcuts: Delete, Escape, Ctrl+Z
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedElementId) {
        e.preventDefault();
        pushHistory(elements.filter((el) => el.id !== selectedElementId));
        setSelectedElementId(null);
      } else if (e.key === 'Escape') {
        setSelectedElementId(null);
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedElementId, elements, pushHistory, handleUndo]);

  // Current page dimensions, text spans & words
  const activePagePreview = pages.find((p) => p.page_number === currentPage) || pages[0];
  const pageWidth = activePagePreview?.width || 595.3;
  const pageHeight = activePagePreview?.height || 841.9;
  const currentTextSpans = activePagePreview?.text_spans || [];
  const currentTextWords = activePagePreview?.text_words || [];

  // Active items depending on user granularity selection: 'word' or 'line'
  const activeDetectedItems =
    granularity === 'word' && currentTextWords.length > 0
      ? currentTextWords
      : currentTextSpans;

  // Approximate typography width measurement
  const measureTextWidth = (
    text: string,
    fontSize: number = 12,
    isBold: boolean = false,
    fontFamily: string = 'sans'
  ) => {
    const factor = fontFamily === 'monospace' ? 0.62 : (isBold ? 0.64 : 0.55);
    return Math.max(24, Math.ceil((text || '').length * fontSize * factor + 14));
  };

  // ── Real-Time Inline Click-to-Edit Existing Text Word or Line (Sejda style) ────────
  const handleEditItem = (item: TextSpan, isWord: boolean = true) => {
    const existing = elements.find((e) => e.id === item.id);
    if (existing) {
      setSelectedElementId(item.id);
      return;
    }

    const calculatedW = Math.max(
      item.width,
      measureTextWidth(item.text, item.font_size, !!item.is_bold, item.font_family || 'sans')
    );

    const newEditElement: PlacedElement = {
      id: item.id,
      type: 'text_edit',
      is_edit: true,
      is_word: isWord,
      original_text: item.text,
      text: item.text,
      page: currentPage,
      x: item.x,
      y: item.y,
      width: calculatedW,
      height: Math.max(item.height, Math.ceil(item.font_size * 1.25)),
      orig_x: item.x,
      orig_y: item.y,
      orig_width: item.width,
      orig_height: item.height,
      origin_x: item.origin_x,
      origin_y: item.origin_y,
      font_size: item.font_size,
      font_name: item.font_name,
      font_family: item.font_family || 'sans',
      is_bold: item.is_bold || false,
      is_italic: item.is_italic || false,
      color: item.color || '#000000',
      opaque: true,
    };

    pushHistory([...elements, newEditElement]);
    setSelectedElementId(item.id);
  };

  // ── Find and Replace All in Real Time ─────────────────────────────────────
  const handleFindAndReplaceAll = () => {
    if (!findQuery.trim()) {
      toast.error('Please enter a word to find.');
      return;
    }

    let matchCount = 0;
    const newEdits: PlacedElement[] = [...elements];

    pages.forEach((p) => {
      const sourceList =
        p.text_words && p.text_words.length > 0 ? p.text_words : p.text_spans || [];

      sourceList.forEach((item) => {
        if (item.text.toLowerCase().includes(findQuery.toLowerCase())) {
          matchCount++;
          const escapedFind = findQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const regex = new RegExp(escapedFind, 'gi');
          const replacedText = item.text.replace(regex, replaceQuery);

          const autoW = Math.max(
            item.width,
            measureTextWidth(replacedText, item.font_size, !!item.is_bold, item.font_family || 'sans')
          );

          const idx = newEdits.findIndex((e) => e.id === item.id);
          const editItem: PlacedElement = {
            id: item.id,
            type: 'text_edit',
            is_edit: true,
            is_word: true,
            original_text: item.text,
            text: replacedText,
            page: p.page_number,
            x: item.x,
            y: item.y,
            width: autoW,
            height: Math.max(item.height, Math.ceil(item.font_size * 1.25)),
            orig_x: item.x,
            orig_y: item.y,
            orig_width: item.width,
            orig_height: item.height,
            origin_x: item.origin_x,
            origin_y: item.origin_y,
            font_size: item.font_size,
            font_name: item.font_name,
            font_family: item.font_family || 'sans',
            is_bold: item.is_bold || false,
            is_italic: item.is_italic || false,
            color: item.color || '#000000',
            opaque: true,
          };

          if (idx >= 0) {
            newEdits[idx] = editItem;
          } else {
            newEdits.push(editItem);
          }
        }
      });
    });

    if (matchCount > 0) {
      pushHistory(newEdits);
      toast.success(`Replaced ${matchCount} occurrence(s) across document!`);
    } else {
      toast('No matching text found in document.', { icon: '🔍' });
    }
  };

  // ── Signature Canvas Handlers ──────────────────────────────────────────────
  const getCanvasPoint = (cvs: HTMLCanvasElement, clientX: number, clientY: number) => {
    const rect = cvs.getBoundingClientRect();
    const scaleX = cvs.width / rect.width;
    const scaleY = cvs.height / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  };

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement>) => {
    isDrawingRef.current = true;
    const cvs = canvasRef.current;
    if (!cvs) return;
    const ctx = cvs.getContext('2d');
    if (!ctx) return;
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = strokeWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const { x, y } = getCanvasPoint(cvs, e.clientX, e.clientY);
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !canvasRef.current) return;
    const cvs = canvasRef.current;
    const ctx = cvs.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCanvasPoint(cvs, e.clientX, e.clientY);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    isDrawingRef.current = false;
  };

  const startDrawingTouch = (e: React.TouchEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const touch = e.touches[0];
    if (!touch || !canvasRef.current) return;
    isDrawingRef.current = true;
    const cvs = canvasRef.current;
    const ctx = cvs.getContext('2d');
    if (!ctx) return;
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = strokeWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const { x, y } = getCanvasPoint(cvs, touch.clientX, touch.clientY);
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const drawTouch = (e: React.TouchEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    if (!isDrawingRef.current || !canvasRef.current) return;
    const touch = e.touches[0];
    if (!touch) return;
    const cvs = canvasRef.current;
    const ctx = cvs.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCanvasPoint(cvs, touch.clientX, touch.clientY);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const clearCanvas = () => {
    if (!canvasRef.current) return;
    const cvs = canvasRef.current;
    const ctx = cvs.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, cvs.width, cvs.height);
  };

  const generateTypedSignatureDataUrl = (): string => {
    const tempCvs = document.createElement('canvas');
    tempCvs.width = 460;
    tempCvs.height = 140;
    const ctx = tempCvs.getContext('2d');
    if (!ctx) return '';

    let fontStack = 'Brush Script MT, cursive';
    if (typedFont === 'dancing') fontStack = '"Dancing Script", cursive';
    if (typedFont === 'calligraphy') fontStack = '"Great Vibes", cursive';
    if (typedFont === 'handwriting') fontStack = '"Caveat", cursive';

    ctx.fillStyle = 'transparent';
    ctx.fillRect(0, 0, 460, 140);
    ctx.font = `italic bold 42px ${fontStack}`;
    ctx.fillStyle = inkColor;
    ctx.textBaseline = 'middle';
    ctx.fillText(typedName || 'Signer', 30, 70);
    return tempCvs.toDataURL('image/png');
  };

  const handlePlaceSignature = (targetX?: number, targetY?: number) => {
    let sigDataUrl = '';
    if (sigMode === 'draw' && canvasRef.current) {
      sigDataUrl = canvasRef.current.toDataURL('image/png');
    } else if (sigMode === 'type') {
      sigDataUrl = generateTypedSignatureDataUrl();
    } else if (sigMode === 'upload' && uploadedSigUrl) {
      sigDataUrl = uploadedSigUrl;
    }

    if (!sigDataUrl) {
      toast.error('Please create, type, or upload your signature first.');
      return;
    }

    const fallbackX = pendingSigCoords
      ? Math.max(0, Math.min(pageWidth - 160, pendingSigCoords.x - 80))
      : Math.max(30, pageWidth / 2 - 80);
    const fallbackY = pendingSigCoords
      ? Math.max(0, Math.min(pageHeight - 60, pendingSigCoords.y - 30))
      : Math.max(30, pageHeight / 2 - 30);

    const posX = targetX !== undefined ? targetX : fallbackX;
    const posY = targetY !== undefined ? targetY : fallbackY;

    const newSig: PlacedElement = {
      id: `sig-${Date.now()}`,
      type: 'signature',
      page: currentPage,
      x: posX,
      y: posY,
      width: 160,
      height: 60,
      data: sigDataUrl,
    };

    pushHistory([...elements, newSig]);
    setSelectedElementId(newSig.id);
    setPendingSigCoords(null);
    setShowSigModal(false);
    toast.success('Signature placed! Drag to reposition.');
  };

  // ── Click Canvas to Place New Annotations ──────────────────────────────────
  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (activeTool === 'edit_text') {
      setSelectedElementId(null);
      return;
    }

    const container = pageContainerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const clickX = (e.clientX - rect.left) / zoom;
    const clickY = (e.clientY - rect.top) / zoom;

    if (clickX < 0 || clickX > pageWidth || clickY < 0 || clickY > pageHeight) return;

    if (activeTool === 'signature') {
      setPendingSigCoords({ x: clickX, y: clickY });
      setShowSigModal(true);
      return;
    }

    if (activeTool === 'add_text') {
      const autoW = Math.max(120, measureTextWidth('Click to type', 12, false, 'sans'));
      const newText: PlacedElement = {
        id: `text-${Date.now()}`,
        type: 'text',
        page: currentPage,
        x: Math.min(Math.round(clickX), pageWidth - 140),
        y: Math.min(Math.round(clickY), pageHeight - 24),
        width: autoW,
        height: 24,
        text: 'Click to type',
        font_size: 12,
        font_family: 'sans',
        is_bold: false,
        is_italic: false,
        color: '#0f172a',
        opaque: false,
      };
      pushHistory([...elements, newText]);
      setSelectedElementId(newText.id);
      return;
    }

    if (activeTool === 'date') {
      const today = new Date().toISOString().split('T')[0];
      const newDate: PlacedElement = {
        id: `date-${Date.now()}`,
        type: 'date',
        page: currentPage,
        x: Math.min(clickX, pageWidth - 120),
        y: Math.min(clickY, pageHeight - 24),
        width: 120,
        height: 24,
        text: today,
        font_size: 11,
        color: '#1e293b',
        opaque: false,
      };
      pushHistory([...elements, newDate]);
      setSelectedElementId(newDate.id);
      return;
    }

    if (activeTool === 'checkbox') {
      const newCheck: PlacedElement = {
        id: `chk-${Date.now()}`,
        type: 'checkbox',
        page: currentPage,
        x: Math.min(clickX, pageWidth - 20),
        y: Math.min(clickY, pageHeight - 20),
        width: 18,
        height: 18,
        checked: true,
      };
      pushHistory([...elements, newCheck]);
      setSelectedElementId(newCheck.id);
      return;
    }

    if (activeTool === 'cross') {
      const newCross: PlacedElement = {
        id: `cross-${Date.now()}`,
        type: 'cross',
        page: currentPage,
        x: Math.min(clickX, pageWidth - 20),
        y: Math.min(clickY, pageHeight - 20),
        width: 18,
        height: 18,
      };
      pushHistory([...elements, newCross]);
      setSelectedElementId(newCross.id);
      return;
    }

    if (activeTool === 'whiteout') {
      const newWhiteout: PlacedElement = {
        id: `whiteout-${Date.now()}`,
        type: 'whiteout',
        page: currentPage,
        x: Math.min(clickX, pageWidth - 140),
        y: Math.min(clickY, pageHeight - 26),
        width: 140,
        height: 26,
      };
      pushHistory([...elements, newWhiteout]);
      setSelectedElementId(newWhiteout.id);
      return;
    }

    if (activeTool === 'highlight') {
      const newHighlight: PlacedElement = {
        id: `high-${Date.now()}`,
        type: 'highlight',
        page: currentPage,
        x: Math.min(clickX, pageWidth - 140),
        y: Math.min(clickY, pageHeight - 22),
        width: 140,
        height: 22,
        color: '#fef08a',
      };
      pushHistory([...elements, newHighlight]);
      setSelectedElementId(newHighlight.id);
      return;
    }
  };

  // ── Drag & Resize Handlers (Pointer Events: PC Mouse + Mobile Touch) ───────
  const handleElementPointerDown = (
    e: React.PointerEvent,
    elId: string,
    action: 'drag' | 'resize' = 'drag'
  ) => {
    e.stopPropagation();
    setSelectedElementId(elId);

    const targetEl = elements.find((item) => item.id === elId);
    if (!targetEl) return;

    const historySnapshot = elements;
    const startX = e.clientX;
    const startY = e.clientY;
    const initialX = targetEl.x;
    const initialY = targetEl.y;
    const initialW = targetEl.width;
    const initialH = targetEl.height;

    let hasMoved = false;

    const onPointerMove = (moveEvt: PointerEvent) => {
      const dx = (moveEvt.clientX - startX) / zoom;
      const dy = (moveEvt.clientY - startY) / zoom;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      hasMoved = true;

      setElements((prev) =>
        prev.map((item) => {
          if (item.id !== elId) return item;

          if (action === 'drag') {
            const nextX = Math.max(0, Math.min(pageWidth - item.width, initialX + dx));
            const nextY = Math.max(0, Math.min(pageHeight - item.height, initialY + dy));
            return { ...item, x: Math.round(nextX), y: Math.round(nextY) };
          } else {
            const nextW = Math.max(16, Math.min(pageWidth - item.x, initialW + dx));
            const nextH = Math.max(16, Math.min(pageHeight - item.y, initialH + dy));
            return { ...item, width: Math.round(nextW), height: Math.round(nextH) };
          }
        })
      );
    };

    const onPointerUp = () => {
      if (hasMoved) {
        setHistory((prev) => [...prev.slice(-15), historySnapshot]);
      }
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  };

  // ── Save & Flatten PDF ──────────────────────────────────────────────────────
  const handleSaveAndDownload = async () => {
    if (!file && !fileId) {
      toast.error('No document uploaded to save.');
      return;
    }

    setIsExporting(true);
    try {
      const fd = new FormData();
      if (file) {
        fd.append('file', file);
      } else if (fileId) {
        fd.append('file_id', fileId);
      }

      fd.append('elements_json', JSON.stringify(elements));
      fd.append('signer_name', typedName || 'Signer');

      const { data } = await apiClient.post('/pdf/sign-and-fill', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      setDownloadResult({
        download_url: data.download_url,
        filename: data.filename || 'edited_document.pdf',
        size: data.size || 0,
      });

      if (!gate.isSubscriptionLocked) {
        downloadFile(data.download_url, data.filename || 'edited_document.pdf');
        toast.success('PDF text edited, flattened & downloaded successfully!');
      } else {
        toast.success('PDF text edited & flattened! Upgrade to download your file.');
        const { useNotificationStore } = await import('@/store/notificationStore');
        useNotificationStore.getState().pushLocalNotification({
          title: 'PDF Edited & Flattened',
          message: data.filename || 'edited_document.pdf',
          severity: 'info',
          event_type: 'pdf.sign_and_fill.completed',
          action_url: '/pricing',
        });
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to save and flatten PDF.');
    } finally {
      setIsExporting(false);
    }
  };

  const selectedElement = elements.find((e) => e.id === selectedElementId);
  const editedSpanIds = new Set(elements.filter((e) => e.is_edit).map((e) => e.id));

  // ══════════════════════════════════════════════════════════════════════════
  // RENDER: INITIAL STATE (Dropzone)
  // ══════════════════════════════════════════════════════════════════════════
  if (!file || pages.length === 0) {
    return (
      <StudioDropZone
        defaultMode={defaultMode}
        getRootProps={getRootProps}
        getInputProps={getInputProps}
        isDragActive={isDragActive}
        isProcessing={isProcessing}
      />
    );
  }

  // ══════════════════════════════════════════════════════════════════════════
  // RENDER: REAL-TIME INTERACTIVE EDITING STUDIO
  // ══════════════════════════════════════════════════════════════════════════
  return (
    <div className="flex-1 bg-slate-100/90 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col pt-[58px] lg:pt-[64px]">
      {/* ── Top Studio Action Bar ───── */}
      <StudioActionBar
        file={file}
        activeTool={activeTool}
        setActiveTool={setActiveTool}
        setSelectedElementId={setSelectedElementId}
        granularity={granularity}
        setGranularity={setGranularity}
        showFindReplace={showFindReplace}
        setShowFindReplace={setShowFindReplace}
        setShowSigModal={setShowSigModal}
        handleUndo={handleUndo}
        historyLength={history.length}
        handleSaveAndDownload={handleSaveAndDownload}
        isExporting={isExporting}
        onResetDocument={() => {
          setFile(null);
          setFileId(null);
          setPages([]);
          setElements([]);
          setHistory([]);
          setSelectedElementId(null);
          setShowFindReplace(false);
          setFindQuery('');
          setReplaceQuery('');
        }}
      />

      {/* ── Find & Replace Drawer ───── */}
      <FindReplaceDrawer
        showFindReplace={showFindReplace}
        findQuery={findQuery}
        setFindQuery={setFindQuery}
        replaceQuery={replaceQuery}
        setReplaceQuery={setReplaceQuery}
        handleFindAndReplaceAll={handleFindAndReplaceAll}
        onClose={() => setShowFindReplace(false)}
      />

      {/* ── Contextual Properties Bar ── */}
      {selectedElement && (
        <ContextualPropertiesBar
          selectedElement={selectedElement}
          setElements={setElements}
          setSelectedElementId={setSelectedElementId}
          pushHistory={pushHistory}
          elements={elements}
        />
      )}

      {/* ── Main Viewport with Floating Controls & PDF Page ──────────────────── */}
      <main className="flex-1 flex flex-col items-center py-4 sm:py-6 px-2.5 sm:px-4 pb-24 md:pb-8 overflow-y-auto overflow-x-hidden">
        <GuestModeBanner className="w-full max-w-4xl mb-3" />
        <ZoomNavigationPill
          currentPage={currentPage}
          totalPages={pages.length}
          setCurrentPage={setCurrentPage}
          activeTool={activeTool}
          granularity={granularity}
          zoom={zoom}
          setZoom={setZoom}
          onFitZoom={() => setZoom(computeFitZoom(pageWidth))}
        />

        <div className="w-full overflow-x-auto pb-2">
          <div className="w-fit mx-auto">
            <DocumentCanvas
              pageContainerRef={pageContainerRef}
              handleCanvasClick={handleCanvasClick}
              pageWidth={pageWidth}
              pageHeight={pageHeight}
              zoom={zoom}
              activePagePreview={activePagePreview}
              currentPage={currentPage}
              activeDetectedItems={activeDetectedItems}
              editedSpanIds={editedSpanIds}
              findQuery={findQuery}
              activeTool={activeTool}
              handleEditItem={handleEditItem}
              granularity={granularity}
              elements={elements}
              selectedElementId={selectedElementId}
              measureTextWidth={measureTextWidth}
              handleElementPointerDown={handleElementPointerDown}
              setSelectedElementId={setSelectedElementId}
              setElements={setElements}
              pushHistory={pushHistory}
            />
          </div>
        </div>

        <ThumbnailStrip
          pages={pages}
          currentPage={currentPage}
          setCurrentPage={setCurrentPage}
        />
      </main>

      {/* ══════════════════════════════════════════════════════════════════════
          MODULAR SUBCOMPONENTS: SIGNATURE CREATION & DOWNLOAD DIALOGS
      ══════════════════════════════════════════════════════════════════════ */}
      <SignatureCreationModal
        isOpen={showSigModal}
        onClose={() => setShowSigModal(false)}
        sigMode={sigMode}
        setSigMode={setSigMode}
        canvasRef={canvasRef}
        startDrawing={startDrawing}
        draw={draw}
        stopDrawing={stopDrawing}
        startDrawingTouch={startDrawingTouch}
        drawTouch={drawTouch}
        clearCanvas={clearCanvas}
        inkColor={inkColor}
        setInkColor={setInkColor}
        strokeWidth={strokeWidth}
        setStrokeWidth={setStrokeWidth}
        typedName={typedName}
        setTypedName={setTypedName}
        typedFont={typedFont}
        setTypedFont={setTypedFont}
        uploadedSigUrl={uploadedSigUrl}
        setUploadedSigUrl={setUploadedSigUrl}
        handlePlaceSignature={handlePlaceSignature}
      />

      <DownloadSuccessDialog
        downloadResult={downloadResult}
        onClose={() => setDownloadResult(null)}
        gate={gate}
      />
    </div>
  );
};

export default PDFSignatureStudioPage;
