// DocuFlow AI — Sejda/Smallpdf-Style Real-Time PDF Text Editor & Form Studio
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Upload,
  Download,
  Trash2,
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Check,
  X,
  PenTool,
  Type,
  Calendar,
  CheckSquare,
  Sparkles,
  Undo2,
  Eraser,
  RefreshCw,
  Search,
  Replace,
  Edit3,
} from 'lucide-react';
import apiClient from '@/api/client';
import toast from 'react-hot-toast';
import { downloadFile } from '@/utils/downloadHelper';
import BackToToolsButton from '@/components/BackToToolsButton';
import { ToolDropZone } from './common/ToolDropZone';

export interface TextSpan {
  id: string;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  origin_x: number;
  origin_y: number;
  font_size: number;
  font_name: string;
  font_family?: 'sans' | 'serif' | 'monospace';
  is_bold?: boolean;
  is_italic?: boolean;
  color: string;
}

export interface PlacedElement {
  id: string;
  type: 'text_edit' | 'text' | 'signature' | 'date' | 'checkbox' | 'cross' | 'whiteout' | 'highlight';
  page: number;
  x: number; // in PDF points
  y: number; // in PDF points
  width: number;
  height: number;
  orig_x?: number;
  orig_y?: number;
  orig_width?: number;
  orig_height?: number;
  origin_x?: number;
  origin_y?: number;
  is_edit?: boolean;
  is_word?: boolean;
  original_text?: string;
  text?: string;
  font_size?: number;
  font_name?: string;
  font_family?: 'sans' | 'serif' | 'monospace';
  is_bold?: boolean;
  is_italic?: boolean;
  color?: string;
  bg_color?: string;
  opaque?: boolean; // whiteout background so old text is completely covered
  checked?: boolean;
  data?: string; // base64 for signatures or images
}

export interface PagePreview {
  page_number: number;
  width: number;
  height: number;
  image_data: string;
  text_spans?: TextSpan[];
  text_words?: TextSpan[];
}

type ActiveToolMode =
  | 'edit_text'
  | 'add_text'
  | 'signature'
  | 'date'
  | 'checkbox'
  | 'cross'
  | 'whiteout'
  | 'highlight';

interface PDFSignatureStudioPageProps {
  /** The active tool to pre-select when the page loads. Determines the focused mode:
   *  - 'edit_text' → Edit PDF (text editing, annotations)
   *  - 'checkbox'  → PDF Forms (form filling focused)
   *  - 'signature' → Sign & Fill PDF (signature + fill)
   */
  defaultMode?: ActiveToolMode;
}

export const PDFSignatureStudioPage: React.FC<PDFSignatureStudioPageProps> = ({ defaultMode = 'edit_text' }) => {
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
  const [sigMode, setSigMode] = useState<'draw' | 'type' | 'upload'>('draw');
  const [typedName, setTypedName] = useState<string>('Alex Morgan');
  const [typedFont, setTypedFont] = useState<'cursive' | 'dancing' | 'calligraphy' | 'handwriting'>('cursive');
  const [inkColor, setInkColor] = useState<string>('#0f172a');
  const [strokeWidth, setStrokeWidth] = useState<number>(2.5);
  const [uploadedSigUrl, setUploadedSigUrl] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawingRef = useRef<boolean>(false);
  const pageContainerRef = useRef<HTMLDivElement>(null);

  // Save history snapshot for Undo
  const pushHistory = useCallback(
    (newElements: PlacedElement[]) => {
      setHistory((prev) => [...prev.slice(-15), elements]);
      setElements(newElements);
    },
    [elements]
  );

  const handleUndo = () => {
    if (history.length === 0) {
      toast('Nothing to undo', { icon: 'ℹ️' });
      return;
    }
    const previous = history[history.length - 1];
    setHistory((prev) => prev.slice(0, -1));
    setElements(previous);
    setSelectedElementId(null);
  };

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
        setActiveTool('edit_text');
        toast.success(`Loaded ${data.pages.length} page(s). Click any word to edit!`);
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

  // Clipboard Paste (Ctrl+V) handler
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].kind === 'file') {
          const pastedFile = items[i].getAsFile();
          if (pastedFile && (pastedFile.type === 'application/pdf' || /\.pdf$/i.test(pastedFile.name))) {
            handlePdfUpload(pastedFile);
            toast.success('PDF loaded from clipboard!');
            break;
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [handlePdfUpload]);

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
  }, [selectedElementId, elements, pushHistory]);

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

  // Approximate typography width measurement so input grows smoothly with every typed character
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
    // Check if this item is already in elements
    const existing = elements.find((e) => e.id === item.id);
    if (existing) {
      setSelectedElementId(item.id);
      return;
    }

    const calculatedW = Math.max(
      item.width,
      measureTextWidth(item.text, item.font_size, !!item.is_bold, item.font_family || 'sans')
    );

    // Add this span/word as an editable text element with whiteout backing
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
      opaque: true, // Auto-whiteout backing so original text is hidden in real time!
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
      // Use words if available, otherwise spans
      const sourceList =
        p.text_words && p.text_words.length > 0 ? p.text_words : p.text_spans || [];

      sourceList.forEach((item) => {
        if (item.text.toLowerCase().includes(findQuery.toLowerCase())) {
          matchCount++;
          // Replace matching occurrence
          const escapedFind = findQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const regex = new RegExp(escapedFind, 'gi');
          const replacedText = item.text.replace(regex, replaceQuery);

          const autoW = Math.max(
            item.width,
            measureTextWidth(replacedText, item.font_size, !!item.is_bold, item.font_family || 'sans')
          );

          // Remove any existing edit for this span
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

    const posX = targetX !== undefined ? targetX : Math.max(30, pageWidth / 2 - 80);
    const posY = targetY !== undefined ? targetY : Math.max(30, pageHeight / 2 - 30);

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
    setShowSigModal(false);
    toast.success('Signature placed! Drag to reposition.');
  };

  // ── Click Canvas to Place New Annotations ──────────────────────────────────
  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    // In edit_text mode, clicking on blank canvas space simply deselects the active element!
    // It must NEVER place an accidental text box!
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

    // ONLY in add_text mode does clicking blank space place a new text box!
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

  // ── Drag & Resize Handlers ──────────────────────────────────────────────────
  const handleElementMouseDown = (
    e: React.MouseEvent,
    elId: string,
    action: 'drag' | 'resize' = 'drag'
  ) => {
    e.stopPropagation();
    setSelectedElementId(elId);

    const targetEl = elements.find((item) => item.id === elId);
    if (!targetEl) return;

    const startMouseX = e.clientX;
    const startMouseY = e.clientY;
    const initialX = targetEl.x;
    const initialY = targetEl.y;
    const initialW = targetEl.width;
    const initialH = targetEl.height;

    let hasMoved = false;

    const onMouseMove = (moveEvt: MouseEvent) => {
      hasMoved = true;
      const dx = (moveEvt.clientX - startMouseX) / zoom;
      const dy = (moveEvt.clientY - startMouseY) / zoom;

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

    const onMouseUp = () => {
      if (hasMoved) {
        setHistory((prev) => [...prev.slice(-15), elements]);
      }
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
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

      downloadFile(data.download_url, data.filename || 'edited_document.pdf');
      toast.success('PDF text edited, flattened & downloaded successfully!');
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to save and flatten PDF.');
    } finally {
      setIsExporting(false);
    }
  };

  const selectedElement = elements.find((e) => e.id === selectedElementId);

  // Set of span IDs that are currently edited (to replace them visually on canvas)
  const editedSpanIds = new Set(elements.filter((e) => e.is_edit).map((e) => e.id));

  // ══════════════════════════════════════════════════════════════════════════
  // RENDER: INITIAL STATE (Dropzone)
  // ══════════════════════════════════════════════════════════════════════════
  if (!file || pages.length === 0) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col pt-16 sm:pt-20 pb-16 px-4">
        <div className="max-w-7xl mx-auto w-full mb-6">
          <BackToToolsButton
            defaultCategory="pdf"
            label="Back to PDF Tools"
            className="text-xs font-semibold text-slate-600 hover:text-slate-900 bg-white hover:bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200/90 shadow-2xs inline-flex items-center gap-1.5 transition"
          />
        </div>

        <ToolDropZone
          title={
            defaultMode === 'signature'
              ? 'Sign & Fill PDF — Digital Signature Studio'
              : defaultMode === 'checkbox'
              ? 'PDF Forms — Fill & Manage Interactive Forms'
              : 'Edit PDF — Real-Time Text Editor & Annotator'
          }
          description={
            defaultMode === 'signature'
              ? 'Draw, type, or upload your signature and fill interactive PDF forms with cryptographic security.'
              : defaultMode === 'checkbox'
              ? 'Click any form field, checkbox, or text area on your PDF to fill it instantly.'
              : 'Click any word or letter on your PDF to edit it in real time, replace text, fill forms, draw signatures, stamp dates & whiteout errors.'
          }
          icon="✏️"
          acceptedFormats={['pdf']}
          maxSizeMB={50}
          getRootProps={getRootProps}
          getInputProps={getInputProps}
          isDragActive={isDragActive}
          buttonText="Choose PDF Document"
          subtitle="Drag & drop your PDF here, browse files, or press Ctrl+V to paste"
          limitText="All text & scanned PDFs supported • Up to 50 MB"
          extraFieldsNode={
            defaultMode === 'signature' ? (
              /* ── Sign & Fill PDF feature panel ── */
              <div className="space-y-4 text-left">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <span className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Digital Signature Studio</span>
                  </span>
                  <span className="text-[11px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200">
                    Cryptographic Security
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-2xs space-y-1">
                    <div className="flex items-center gap-2 font-bold text-xs text-slate-900">
                      <span className="w-6 h-6 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center text-xs">✍️</span>
                      Draw Your Signature
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Use your mouse or touch to draw a handwritten signature with smooth stylus-quality ink directly on the PDF.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-2xs space-y-1">
                    <div className="flex items-center gap-2 font-bold text-xs text-slate-900">
                      <span className="w-6 h-6 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center text-xs">🖋️</span>
                      Type in Cursive
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Type your name and choose from cursive, calligraphy, or handwriting fonts to generate a professional signature instantly.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-2xs space-y-1">
                    <div className="flex items-center gap-2 font-bold text-xs text-slate-900">
                      <span className="w-6 h-6 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center text-xs">📤</span>
                      Upload Signature Image
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Upload a transparent PNG scan of your handwritten signature or official stamp seal to place anywhere on the PDF.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-2xs space-y-1">
                    <div className="flex items-center gap-2 font-bold text-xs text-slate-900">
                      <span className="w-6 h-6 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center text-xs">🔐</span>
                      Cryptographic Audit Trail
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Every signed PDF is embedded with a tamper-evident certificate ID, signer name, timestamp, and SHA-256 document hash.
                    </p>
                  </div>
                </div>
              </div>
            ) : defaultMode === 'checkbox' ? (
              /* ── PDF Forms feature panel ── */
              <div className="space-y-4 text-left">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <span className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-violet-600" />
                    <span>Interactive Form Filler</span>
                  </span>
                  <span className="text-[11px] font-bold text-violet-600 bg-violet-50 px-2 py-0.5 rounded-lg border border-violet-200">
                    AcroForm &amp; XFA Ready
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-2xs space-y-1">
                    <div className="flex items-center gap-2 font-bold text-xs text-slate-900">
                      <span className="w-6 h-6 rounded-lg bg-violet-50 text-violet-600 flex items-center justify-center text-xs">📋</span>
                      Fill Text Fields
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Click any text field on the form — name, date, address — and type directly into it with instant visual feedback.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-2xs space-y-1">
                    <div className="flex items-center gap-2 font-bold text-xs text-slate-900">
                      <span className="w-6 h-6 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center text-xs">☑️</span>
                      Check &amp; Uncheck Boxes
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Toggle checkboxes and radio buttons on government forms, applications, and surveys with a single click.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-2xs space-y-1">
                    <div className="flex items-center gap-2 font-bold text-xs text-slate-900">
                      <span className="w-6 h-6 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center text-xs">📅</span>
                      Add Dates &amp; Initials
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Insert today's date automatically or type custom dates and initials into any signature or date field on the form.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-2xs space-y-1">
                    <div className="flex items-center gap-2 font-bold text-xs text-slate-900">
                      <span className="w-6 h-6 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center text-xs">💾</span>
                      Flatten &amp; Download
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Export a flattened, non-editable PDF with all your form data baked in — ready to email, print, or archive.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              /* ── Edit PDF feature panel (default: edit_text) ── */
              <div className="space-y-4 text-left">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <span className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-brand-600" />
                    <span>Real-Time PDF Text Editing Engine</span>
                  </span>
                  <span className="text-[11px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200">
                    Sejda/Smallpdf Parity
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-2xs space-y-1">
                    <div className="flex items-center gap-2 font-bold text-xs text-slate-900">
                      <span className="w-6 h-6 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center text-xs">✏️</span>
                      Edit Real-Time Words &amp; Letters
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Click any existing word or text line directly on the PDF to change letters, correct typos, or rewrite names.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-2xs space-y-1">
                    <div className="flex items-center gap-2 font-bold text-xs text-slate-900">
                      <span className="w-6 h-6 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center text-xs">🔍</span>
                      Find &amp; Replace Tool
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Quickly search for any word or phrase across the entire PDF and replace all occurrences automatically.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-2xs space-y-1">
                    <div className="flex items-center gap-2 font-bold text-xs text-slate-900">
                      <span className="w-6 h-6 rounded-lg bg-orange-50 text-orange-600 flex items-center justify-center text-xs">🖊️</span>
                      Add New Text Anywhere
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Place new text boxes anywhere on any page — add labels, notes, corrections, or extra information freely.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-2xs space-y-1">
                    <div className="flex items-center gap-2 font-bold text-xs text-slate-900">
                      <span className="w-6 h-6 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center text-xs">⬜</span>
                      Whiteout &amp; Highlight
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Cover unwanted text with a clean whiteout block, or highlight important passages in any colour.
                    </p>
                  </div>
                </div>
              </div>
            )
          }
        />

        {/* Loading Spinner Overlay when rendering preview */}
        {isProcessing && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center">
            <div className="bg-white p-6 rounded-3xl shadow-2xl border border-slate-200 flex flex-col items-center space-y-3 max-w-xs text-center">
              <RefreshCw className="w-8 h-8 text-brand-600 animate-spin" />
              <h3 className="text-sm font-bold text-slate-900">Extracting Text & Words</h3>
              <p className="text-xs text-slate-500">Preparing real-time editable document layers...</p>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ══════════════════════════════════════════════════════════════════════════
  // RENDER: REAL-TIME INTERACTIVE EDITING STUDIO
  // ══════════════════════════════════════════════════════════════════════════
  return (
    <div className="min-h-screen bg-slate-100/90 text-slate-900 flex flex-col pt-16">
      {/* ── Top Studio Action Bar (Single horizontal row matching image 2) ───── */}
      <header className="sticky top-16 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/90 px-2 sm:px-4 py-2 shadow-2xs">
        <div className="w-full flex items-center justify-between flex-nowrap gap-1.5 sm:gap-2 lg:gap-3">
          {/* Left: Document Info & Back */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-nowrap min-w-0">
            <BackToToolsButton
              defaultCategory="pdf"
              label="Back"
              className="text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-2.5 sm:px-3 py-1.5 rounded-full border border-slate-200/60 transition cursor-pointer shrink-0"
            />
            <button
              onClick={() => {
                setFile(null);
                setPages([]);
                setElements([]);
              }}
              className="text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-200/60 px-2.5 sm:px-3 py-1.5 rounded-full transition cursor-pointer whitespace-nowrap shrink-0"
              title="Change document"
            >
              Change PDF
            </button>

            <div className="h-4 w-px bg-slate-300 hidden sm:block mx-0.5 shrink-0" />

            <div className="hidden sm:flex items-center gap-1.5 min-w-0">
              <span className="text-xs font-bold text-slate-800 truncate max-w-[80px] md:max-w-[130px] lg:max-w-[180px] shrink" title={file.name}>
                {file.name}
              </span>
              <span className="text-[10px] sm:text-[11px] font-medium text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded-full border border-slate-200/60 whitespace-nowrap shrink-0">
                {(file.size / 1024).toFixed(0)} KB
              </span>
            </div>
          </div>

          {/* Center: Tools Palette (Text Edit, New Text, Signature, Find, etc.) */}
          <div className="flex items-center bg-slate-100/90 p-0.5 sm:p-1 rounded-full border border-slate-200/90 shadow-2xs shrink-0 flex-nowrap gap-0.5">
            <button
              type="button"
              onClick={() => {
                setActiveTool('edit_text');
                setSelectedElementId(null);
              }}
              className={`px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeTool === 'edit_text'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
              title="Click any word or letter on the PDF to edit in real time"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit Text</span>
            </button>

            {/* Granularity switch: Word vs Line (Always stable and permanently visible) */}
            <div className="flex items-center bg-white p-0.5 rounded-full border border-slate-200 shadow-2xs mx-0.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setGranularity('word');
                  setActiveTool('edit_text');
                  setSelectedElementId(null);
                }}
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
                  granularity === 'word' && activeTool === 'edit_text'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : granularity === 'word'
                      ? 'bg-blue-50 text-blue-700'
                      : 'text-slate-600 hover:text-blue-700'
                }`}
                title="Click any individual word or number to edit in real time"
              >
                <span>🔤</span>
                <span>Word Mode</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setGranularity('line');
                  setActiveTool('edit_text');
                  setSelectedElementId(null);
                }}
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
                  granularity === 'line' && activeTool === 'edit_text'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : granularity === 'line'
                      ? 'bg-blue-50 text-blue-700'
                      : 'text-slate-600 hover:text-blue-700'
                }`}
                title="Click any full line or phrase to edit together"
              >
                <span>📄</span>
                <span>Line Mode</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setActiveTool('add_text');
                setSelectedElementId(null);
              }}
              className={`px-2 sm:px-2.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeTool === 'add_text'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
              title="Click anywhere to add a new text box"
            >
              <Type className="w-3.5 h-3.5" />
              <span>Add Text</span>
            </button>

            <button
              type="button"
              onClick={() => setShowFindReplace((prev) => !prev)}
              className={`px-2 sm:px-2.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                showFindReplace
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
              title="Find and replace words across document"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Find & Replace</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSigModal(true)}
              className="px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 shadow-2xs mx-0.5 transition-all cursor-pointer whitespace-nowrap shrink-0"
              title="Draw, type, or upload signature"
            >
              <PenTool className="w-3.5 h-3.5 text-emerald-600" />
              <span>Signature</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTool('date')}
              className={`px-2 sm:px-2.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeTool === 'date'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
              title="Click to place date stamp"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Date</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTool('checkbox')}
              className={`px-2 sm:px-2.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeTool === 'checkbox'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
              title="Click to place checkmark"
            >
              <CheckSquare className="w-3.5 h-3.5" />
              <span>Check</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTool('whiteout')}
              className={`px-2 sm:px-2.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeTool === 'whiteout'
                  ? 'bg-slate-800 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
              title="Click to place whiteout eraser block"
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>Whiteout</span>
            </button>
          </div>

          {/* Right: Undo & Save */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-nowrap">
            <button
              type="button"
              onClick={handleUndo}
              disabled={history.length === 0}
              className="w-8 h-8 flex items-center justify-center rounded-full border border-slate-200 text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 disabled:opacity-40 transition shadow-2xs cursor-pointer shrink-0"
              title="Undo last edit (Ctrl+Z)"
            >
              <Undo2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleSaveAndDownload}
              disabled={isExporting}
              className="px-3 sm:px-4 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm shadow-emerald-600/20 flex items-center gap-1.5 disabled:opacity-50 transition cursor-pointer shrink-0 whitespace-nowrap"
            >
              {isExporting ? (
                <RotateCcw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5 stroke-[2.5]" />
              )}
              <span>Save & Download PDF</span>
            </button>
          </div>
        </div>
      </header>

      {/* ── Find & Replace Drawer ────────────────────────────────────────────── */}
      <AnimatePresence>
        {showFindReplace && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="bg-indigo-50 border-b border-indigo-200/80 px-4 py-3 overflow-hidden z-20"
          >
            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3 flex-1 min-w-[280px]">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-indigo-900">Find:</span>
                  <input
                    type="text"
                    value={findQuery}
                    onChange={(e) => setFindQuery(e.target.value)}
                    placeholder="Word to find in PDF..."
                    className="bg-white border border-indigo-200 rounded-xl px-3 py-1.5 text-xs text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <span className="font-bold text-indigo-900">Replace:</span>
                  <input
                    type="text"
                    value={replaceQuery}
                    onChange={(e) => setReplaceQuery(e.target.value)}
                    placeholder="Replacement text..."
                    className="bg-white border border-indigo-200 rounded-xl px-3 py-1.5 text-xs text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleFindAndReplaceAll}
                  className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-xs transition flex items-center gap-1.5"
                >
                  <Replace className="w-3.5 h-3.5" />
                  <span>Replace All</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowFindReplace(false)}
                className="text-indigo-600 hover:text-indigo-900 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── iLovePDF-Style Contextual Properties Bar (appears when element selected) ── */}
      {selectedElement && (
        <div className="bg-white border-b border-slate-200 px-4 py-2 shadow-xs z-20 transition-all">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-extrabold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200/80 flex items-center gap-1.5 text-[11px]">
                <Edit3 className="w-3.5 h-3.5 text-blue-600" />
                {selectedElement.is_edit ? 'Edit PDF Text' : selectedElement.type === 'text' ? 'Text Box' : selectedElement.type}:
              </span>

              {/* Text / Text Edit typography options */}
              {(selectedElement.type === 'text' || selectedElement.type === 'text_edit') && (
                <>
                  {/* Font Family */}
                  <select
                    value={selectedElement.font_family || 'sans'}
                    onChange={(e) => {
                      const fam = e.target.value as 'sans' | 'serif' | 'monospace';
                      setElements((prev) =>
                        prev.map((item) =>
                          item.id === selectedElement.id ? { ...item, font_family: fam } : item
                        )
                      );
                    }}
                    className="bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="sans">Arial / Sans</option>
                    <option value="serif">Times / Serif</option>
                    <option value="monospace">Courier / Mono</option>
                  </select>

                  {/* Font Size controls */}
                  <div className="flex items-center bg-slate-50 border border-slate-300 rounded-lg overflow-hidden">
                    <button
                      type="button"
                      onClick={() => {
                        setElements((prev) =>
                          prev.map((item) =>
                            item.id === selectedElement.id
                              ? { ...item, font_size: Math.max(6, (item.font_size || 12) - 1) }
                              : item
                          )
                        );
                      }}
                      className="px-2 py-1 hover:bg-slate-200 text-xs font-bold text-slate-700"
                      title="Decrease font size"
                    >
                      -
                    </button>
                    <span className="px-2 text-xs font-mono font-bold text-slate-800">
                      {selectedElement.font_size || 12} pt
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setElements((prev) =>
                          prev.map((item) =>
                            item.id === selectedElement.id
                              ? { ...item, font_size: Math.min(72, (item.font_size || 12) + 1) }
                              : item
                          )
                        );
                      }}
                      className="px-2 py-1 hover:bg-slate-200 text-xs font-bold text-slate-700"
                      title="Increase font size"
                    >
                      +
                    </button>
                  </div>

                  {/* Bold toggle */}
                  <button
                    type="button"
                    onClick={() => {
                      setElements((prev) =>
                        prev.map((item) =>
                          item.id === selectedElement.id ? { ...item, is_bold: !item.is_bold } : item
                        )
                      );
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-black transition ${
                      selectedElement.is_bold
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300'
                    }`}
                    title="Bold"
                  >
                    B
                  </button>

                  {/* Italic toggle */}
                  <button
                    type="button"
                    onClick={() => {
                      setElements((prev) =>
                        prev.map((item) =>
                          item.id === selectedElement.id ? { ...item, is_italic: !item.is_italic } : item
                        )
                      );
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-serif italic font-bold transition ${
                      selectedElement.is_italic
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300'
                    }`}
                    title="Italic"
                  >
                    I
                  </button>

                  {/* Color Palette */}
                  <div className="flex items-center gap-1.5 bg-slate-50 px-2 py-1 rounded-lg border border-slate-300">
                    <span className="text-[11px] text-slate-500 font-semibold">Color:</span>
                    {['#000000', '#1e3a8a', '#dc2626', '#16a34a', '#d97706'].map((col) => (
                      <button
                        key={col}
                        type="button"
                        onClick={() =>
                          setElements((prev) =>
                            prev.map((item) =>
                              item.id === selectedElement.id ? { ...item, color: col } : item
                            )
                          )
                        }
                        style={{ backgroundColor: col }}
                        className={`w-4 h-4 rounded-full border border-slate-300 transition ${
                          selectedElement.color === col
                            ? 'ring-2 ring-blue-600 scale-110'
                            : 'hover:scale-105'
                        }`}
                      />
                    ))}
                    <input
                      type="color"
                      value={selectedElement.color || '#000000'}
                      onChange={(e) =>
                        setElements((prev) =>
                          prev.map((item) =>
                            item.id === selectedElement.id ? { ...item, color: e.target.value } : item
                          )
                        )
                      }
                      className="w-5 h-5 rounded cursor-pointer border-0 p-0 bg-transparent"
                      title="Custom color"
                    />
                  </div>

                  {/* Whiteout / Opaque Mask Toggle */}
                  <button
                    type="button"
                    onClick={() => {
                      setElements((prev) =>
                        prev.map((item) =>
                          item.id === selectedElement.id ? { ...item, opaque: !item.opaque } : item
                        )
                      );
                    }}
                    className={`text-xs font-semibold px-2.5 py-1 rounded-lg border transition flex items-center gap-1.5 ${
                      selectedElement.opaque || selectedElement.is_edit
                        ? 'bg-slate-100 text-slate-800 border-slate-300 shadow-2xs'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                    title="Toggle solid whiteout mask behind text"
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        selectedElement.opaque || selectedElement.is_edit
                          ? 'bg-emerald-500'
                          : 'bg-slate-300'
                      }`}
                    />
                    <span>Whiteout Mask</span>
                  </button>

                  {/* Revert original text */}
                  {selectedElement.is_edit && selectedElement.original_text && (
                    <button
                      type="button"
                      onClick={() => {
                        setElements((prev) =>
                          prev.map((item) =>
                            item.id === selectedElement.id
                              ? { ...item, text: item.original_text }
                              : item
                          )
                        );
                      }}
                      className="text-xs font-semibold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-300 px-2.5 py-1 rounded-lg transition"
                      title="Reset back to original PDF text"
                    >
                      ↺ Revert Text
                    </button>
                  )}
                </>
              )}

              {/* Signature controls */}
              {selectedElement.type === 'signature' && (
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-600 font-semibold">Size:</span>
                  {[
                    { label: 'Small', w: 120, h: 45 },
                    { label: 'Medium', w: 160, h: 60 },
                    { label: 'Large', w: 220, h: 80 },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() =>
                        setElements((prev) =>
                          prev.map((item) =>
                            item.id === selectedElement.id
                              ? { ...item, width: preset.w, height: preset.h }
                              : item
                          )
                        )
                      }
                      className="bg-white border border-slate-300 hover:bg-blue-50 px-2.5 py-1 rounded-lg text-slate-700 font-semibold text-xs"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Delete / Commit buttons */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  pushHistory(elements.filter((e) => e.id !== selectedElement.id));
                  setSelectedElementId(null);
                }}
                className="text-rose-600 hover:text-rose-700 font-bold flex items-center gap-1 bg-white hover:bg-rose-50 px-2.5 py-1 rounded-lg border border-rose-200 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{selectedElement.is_edit ? 'Undo Edit' : 'Delete'}</span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedElementId(null)}
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-3 py-1 rounded-lg shadow-xs transition flex items-center gap-1"
                title="Finish editing (Enter / Esc)"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Done</span>
              </button>
            </div>
          </div>
        </div>
      )}



      {/* ── Main Viewport with Floating Controls & PDF Page ──────────────────── */}
      <main className="flex-1 flex flex-col items-center py-6 px-4 overflow-auto">
        {/* Navigation & Zoom Pill Float */}
        <div className="flex items-center justify-between w-full max-w-[620px] mb-3 bg-white border border-slate-200/90 rounded-2xl px-4 py-2 shadow-sm text-xs font-semibold text-slate-700">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="p-1 rounded-lg hover:bg-slate-100 disabled:opacity-30 transition"
              title="Previous Page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-bold text-slate-900 px-1">
              Page {currentPage} of {pages.length}
            </span>
            <button
              type="button"
              disabled={currentPage >= pages.length}
              onClick={() => setCurrentPage((p) => Math.min(pages.length, p + 1))}
              className="p-1 rounded-lg hover:bg-slate-100 disabled:opacity-30 transition"
              title="Next Page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="text-[11px] font-bold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200">
            {activeTool === 'edit_text'
              ? '💡 Click any word on the document to edit letters/text'
              : `Click to place ${activeTool}`}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.1).toFixed(1))))}
              className="p-1 rounded-lg hover:bg-slate-100 transition"
              title="Zoom Out"
            >
              <ZoomOut className="w-4 h-4 text-slate-600" />
            </button>
            <span className="font-mono text-slate-800 w-11 text-center font-bold">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.1).toFixed(1))))}
              className="p-1 rounded-lg hover:bg-slate-100 transition"
              title="Zoom In"
            >
              <ZoomIn className="w-4 h-4 text-slate-600" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1.0)}
              className="text-[10px] font-bold text-slate-500 hover:text-slate-800 px-1.5 py-0.5 rounded bg-slate-100"
            >
              100%
            </button>
          </div>
        </div>

        {/* ── Document Page Canvas ───────────────────────────────────────────── */}
        <div
          ref={pageContainerRef}
          onClick={handleCanvasClick}
          className="relative bg-white shadow-2xl rounded-lg overflow-hidden select-none border border-slate-300 transition-all cursor-default"
          style={{
            width: `${pageWidth * zoom}px`,
            height: `${pageHeight * zoom}px`,
          }}
        >
          {/* Base High-Resolution Rendered PDF Page */}
          {activePagePreview && (
            <img
              src={activePagePreview.image_data}
              alt={`Page ${currentPage}`}
              className="w-full h-full pointer-events-none object-contain select-none"
              draggable={false}
            />
          )}

          {/* ══════════════════════════════════════════════════════════════════
              SEJDA / ILOVEPDF REAL-TIME DETECTED TEXT LAYER (Words / Lines)
              (Allows user to click any existing word or letter to edit in real time)
          ══════════════════════════════════════════════════════════════════ */}
          {activeDetectedItems.map((item) => {
            const isBeingEdited = editedSpanIds.has(item.id);
            if (isBeingEdited) return null; // Rendered by placed elements layer below

            const isFindMatch =
              !!findQuery.trim() &&
              item.text.toLowerCase().includes(findQuery.toLowerCase());

            return (
              <div
                key={item.id}
                onClick={(e) => {
                  if (activeTool !== 'edit_text' && !isFindMatch) return;
                  e.stopPropagation();
                  handleEditItem(item, granularity === 'word');
                }}
                style={{
                  position: 'absolute',
                  left: `${item.x * zoom}px`,
                  top: `${item.y * zoom}px`,
                  width: `${item.width * zoom}px`,
                  height: `${item.height * zoom}px`,
                  pointerEvents: activeTool === 'edit_text' || isFindMatch ? 'auto' : 'none',
                }}
                className={`group absolute cursor-text rounded-xs transition-colors ${
                  isFindMatch
                    ? 'ring-2 ring-amber-400 bg-amber-300/40 z-20'
                    : activeTool === 'edit_text'
                    ? 'hover:bg-blue-500/10 hover:ring-1 hover:ring-blue-500/80 z-15'
                    : ''
                }`}
                title={activeTool === 'edit_text' ? `Click to edit: "${item.text}"` : undefined}
              />
            );
          })}

          {/* ══════════════════════════════════════════════════════════════════
              PLACED & EDITED ELEMENTS LAYER (Unobstructed Canvas, Clean iLovePDF Handles)
          ══════════════════════════════════════════════════════════════════ */}
          {elements
            .filter((el) => el.page === currentPage)
            .map((el) => {
              const isSelected = selectedElementId === el.id;
              const isText = el.type === 'text_edit' || el.type === 'text';

              // Dynamic auto-expanding width calculation so typed letters never get clipped
              const autoW = isText
                ? Math.max(
                    el.width,
                    el.orig_width || 0,
                    measureTextWidth(
                      el.text || '',
                      el.font_size,
                      !!el.is_bold,
                      el.font_family || 'sans'
                    )
                  )
                : el.width;

              const autoH = isText
                ? Math.max(
                    el.height,
                    el.orig_height || 0,
                    Math.ceil((el.font_size || 12) * 1.3)
                  )
                : el.height;

              const fontFamilyCss =
                el.font_family === 'serif'
                  ? '"Times New Roman", Times, Georgia, serif'
                  : el.font_family === 'monospace'
                  ? 'ui-monospace, "Courier New", monospace'
                  : 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

              return (
                <div
                  key={el.id}
                  style={{
                    position: 'absolute',
                    left: `${el.x * zoom}px`,
                    top: `${el.y * zoom}px`,
                    width: `${autoW * zoom}px`,
                    height: `${autoH * zoom}px`,
                    zIndex: isSelected ? 40 : 25,
                  }}
                  onMouseDown={(e) => handleElementMouseDown(e, el.id, 'drag')}
                  className={`group absolute cursor-move transition-shadow rounded-xs ${
                    isSelected
                      ? 'border border-blue-600 ring-2 ring-blue-500/30 shadow-xs'
                      : 'hover:border hover:border-blue-400/70'
                  } ${
                    el.type === 'whiteout'
                      ? 'bg-white border border-slate-300'
                      : el.type === 'highlight'
                      ? 'bg-yellow-300/40 border border-yellow-400/50'
                      : ''
                  }`}
                >
                  {/* Clean Solid Whiteout Mask underneath edited text to completely cover original letters */}
                  {(el.opaque || el.is_edit) && (
                    <div
                      style={{
                        position: 'absolute',
                        top: '-1px',
                        left: '-1px',
                        right: '-1px',
                        bottom: '-1px',
                        backgroundColor: '#ffffff',
                      }}
                      className="rounded-xs pointer-events-none z-0"
                    />
                  )}

                  {/* Inline Word/Letter Real-Time Text Input (for both edits and new text) */}
                  {isText && (
                    <div className="relative z-10 w-full h-full flex items-center px-0.5">
                      <input
                        type="text"
                        value={el.text ?? ''}
                        autoFocus={isSelected}
                        onChange={(e) => {
                          const val = e.target.value;
                          const nextW = Math.max(
                            el.orig_width || 0,
                            measureTextWidth(
                              val,
                              el.font_size,
                              !!el.is_bold,
                              el.font_family || 'sans'
                            )
                          );
                          setElements((prev) =>
                            prev.map((item) =>
                              item.id === el.id ? { ...item, text: val, width: nextW } : item
                            )
                          );
                        }}
                        onFocus={() => setSelectedElementId(el.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === 'Escape') {
                            e.preventDefault();
                            setSelectedElementId(null);
                          }
                        }}
                        style={{
                          fontSize: `${(el.font_size || 12) * zoom}px`,
                          fontFamily: fontFamilyCss,
                          fontWeight: el.is_bold ? 700 : 500,
                          fontStyle: el.is_italic ? 'italic' : 'normal',
                          color: el.color || '#000000',
                          lineHeight: 1,
                        }}
                        className="relative z-10 w-full h-full bg-transparent border-none outline-none leading-none p-0 cursor-text select-text"
                      />
                    </div>
                  )}

                  {/* Element Content: Signature */}
                  {el.type === 'signature' && el.data && (
                    <img
                      src={el.data}
                      alt="Signature"
                      className="w-full h-full object-contain pointer-events-none select-none"
                    />
                  )}

                  {/* Element Content: Date Stamp */}
                  {el.type === 'date' && (
                    <div
                      style={{
                        fontSize: `${(el.font_size || 11) * zoom}px`,
                        color: el.color || '#1e293b',
                      }}
                      className="w-full h-full flex items-center px-1 font-mono font-bold select-none bg-white"
                    >
                      {el.text}
                    </div>
                  )}

                  {/* Element Content: Checkmark */}
                  {el.type === 'checkbox' && (
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        setElements((prev) =>
                          prev.map((item) =>
                            item.id === el.id ? { ...item, checked: !item.checked } : item
                          )
                        );
                      }}
                      className="w-full h-full flex items-center justify-center cursor-pointer border border-slate-700 bg-white rounded-xs shadow-2xs"
                    >
                      {el.checked && (
                        <Check
                          style={{ strokeWidth: 3.5 }}
                          className="w-full h-full text-emerald-600 p-0.5"
                        />
                      )}
                    </div>
                  )}

                  {/* Element Content: Cross Mark */}
                  {el.type === 'cross' && (
                    <div className="w-full h-full flex items-center justify-center border border-slate-700 bg-white rounded-xs shadow-2xs">
                      <X
                        style={{ strokeWidth: 3.5 }}
                        className="w-full h-full text-rose-600 p-0.5"
                      />
                    </div>
                  )}

                  {/* Element Content: Whiteout Block label */}
                  {el.type === 'whiteout' && isSelected && (
                    <div className="absolute inset-0 flex items-center justify-center text-[10px] font-mono text-slate-400 select-none pointer-events-none">
                      Whiteout
                    </div>
                  )}

                  {/* Selection Chrome: Corner Handles & Quick Delete button (iLovePDF Style) */}
                  {isSelected && (
                    <>
                      {/* Corner dots */}
                      <div className="absolute -top-1 -left-1 w-2 h-2 bg-white border border-blue-600 rounded-2xs pointer-events-none z-30" />
                      <div className="absolute -top-1 -right-1 w-2 h-2 bg-white border border-blue-600 rounded-2xs pointer-events-none z-30" />
                      <div className="absolute -bottom-1 -left-1 w-2 h-2 bg-white border border-blue-600 rounded-2xs pointer-events-none z-30" />
                      <div className="absolute -bottom-1 -right-1 w-2 h-2 bg-white border border-blue-600 rounded-2xs pointer-events-none z-30" />

                      {/* Delete button on top right */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          pushHistory(elements.filter((item) => item.id !== el.id));
                          setSelectedElementId(null);
                        }}
                        className="absolute -top-2.5 -right-2.5 w-5 h-5 bg-rose-600 hover:bg-rose-700 text-white rounded-full flex items-center justify-center shadow-xs cursor-pointer transition z-40"
                        title={el.is_edit ? 'Undo word edit' : 'Delete element'}
                      >
                        <X className="w-3 h-3" />
                      </button>

                      {/* Resize Corner Handle on bottom right (only for annotations) */}
                      {!el.is_edit && (
                        <div
                          onMouseDown={(e) => handleElementMouseDown(e, el.id, 'resize')}
                          className="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 bg-blue-600 border border-white rounded-2xs cursor-nwse-resize shadow-xs z-35"
                          title="Drag to resize"
                        />
                      )}
                    </>
                  )}
                </div>
              );
            })}
        </div>

        {/* ── Multi-Page Navigation Thumbnail Strip ───────────────────────────── */}
        {pages.length > 1 && (
          <div className="mt-6 flex items-center gap-2 max-w-full overflow-x-auto p-2 bg-white rounded-2xl border border-slate-200/80 shadow-2xs">
            {pages.map((p) => (
              <button
                key={p.page_number}
                type="button"
                onClick={() => setCurrentPage(p.page_number)}
                className={`relative rounded-lg border-2 p-1 transition flex flex-col items-center shrink-0 ${
                  currentPage === p.page_number
                    ? 'border-brand-600 bg-brand-50 shadow-xs'
                    : 'border-slate-200 hover:border-slate-300 bg-slate-50'
                }`}
              >
                <div className="w-14 h-20 bg-white overflow-hidden rounded shadow-2xs">
                  <img
                    src={p.image_data}
                    alt={`Page ${p.page_number}`}
                    className="w-full h-full object-cover pointer-events-none"
                  />
                </div>
                <span className="text-[10px] font-bold text-slate-700 mt-1">
                  Page {p.page_number}
                </span>
              </button>
            ))}
          </div>
        )}
      </main>

      {/* ══════════════════════════════════════════════════════════════════════
          SIGNATURE CREATION MODAL
      ══════════════════════════════════════════════════════════════════════ */}
      <AnimatePresence>
        {showSigModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
                    <PenTool className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Add Signature</h3>
                    <p className="text-[11px] text-slate-500">Create your realistic legal digital signature</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSigModal(false)}
                  className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Mode Tabs */}
              <div className="px-6 pt-4 flex gap-2">
                {[
                  { id: 'draw', label: 'Draw with Pen', icon: PenTool },
                  { id: 'type', label: 'Type in Script', icon: Type },
                  { id: 'upload', label: 'Upload Image', icon: Upload },
                ].map((tab) => {
                  const Icon = tab.icon;
                  const isActive = sigMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setSigMode(tab.id as any)}
                      className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                        isActive
                          ? 'bg-slate-900 text-white shadow-xs'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Modal Content */}
              <div className="p-6 space-y-4">
                {sigMode === 'draw' && (
                  <div className="space-y-3">
                    <div className="relative border-2 border-dashed border-slate-300 rounded-2xl bg-slate-50/60 overflow-hidden">
                      <canvas
                        ref={canvasRef}
                        width={460}
                        height={160}
                        onMouseDown={startDrawing}
                        onMouseMove={draw}
                        onMouseUp={stopDrawing}
                        onMouseLeave={stopDrawing}
                        onTouchStart={startDrawingTouch}
                        onTouchMove={drawTouch}
                        onTouchEnd={stopDrawing}
                        className="w-full h-40 cursor-crosshair touch-none"
                      />
                      <button
                        type="button"
                        onClick={clearCanvas}
                        className="absolute bottom-2 right-2 px-2.5 py-1 text-[11px] font-bold text-slate-500 hover:text-rose-600 bg-white/90 rounded-lg border border-slate-200 shadow-2xs"
                      >
                        Clear
                      </button>
                    </div>

                    <div className="flex items-center justify-between text-xs pt-1">
                      <div className="flex items-center gap-2">
                        <span className="text-slate-500 font-semibold">Ink Color:</span>
                        {[
                          { color: '#0f172a', label: 'Black' },
                          { color: '#1e3a8a', label: 'Executive Blue' },
                          { color: '#0f2b5c', label: 'Navy' },
                        ].map((ink) => (
                          <button
                            key={ink.color}
                            type="button"
                            onClick={() => setInkColor(ink.color)}
                            style={{ backgroundColor: ink.color }}
                            className={`w-5 h-5 rounded-full border ${
                              inkColor === ink.color
                                ? 'ring-2 ring-brand-500 ring-offset-1 scale-110'
                                : 'border-slate-300'
                            }`}
                            title={ink.label}
                          />
                        ))}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span className="text-slate-500 font-semibold">Stroke:</span>
                        {[
                          { w: 1.5, label: 'Fine' },
                          { w: 2.5, label: 'Medium' },
                          { w: 4.0, label: 'Bold' },
                        ].map((sw) => (
                          <button
                            key={sw.label}
                            type="button"
                            onClick={() => setStrokeWidth(sw.w)}
                            className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                              strokeWidth === sw.w
                                ? 'bg-slate-900 text-white'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {sw.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {sigMode === 'type' && (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                        Your Full Name
                      </label>
                      <input
                        type="text"
                        value={typedName}
                        onChange={(e) => setTypedName(e.target.value)}
                        placeholder="e.g. John Doe"
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                        Choose Calligraphy Style
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { id: 'cursive', label: 'Classic Script', font: 'Brush Script MT, cursive' },
                          { id: 'dancing', label: 'Modern Cursive', font: 'cursive' },
                          { id: 'calligraphy', label: 'Elegant Formal', font: 'serif' },
                          { id: 'handwriting', label: 'Natural Handwriting', font: 'cursive' },
                        ].map((fontItem) => {
                          const isSel = typedFont === fontItem.id;
                          return (
                            <button
                              key={fontItem.id}
                              type="button"
                              onClick={() => setTypedFont(fontItem.id as any)}
                              className={`p-3 rounded-2xl border text-left transition ${
                                isSel
                                  ? 'border-brand-600 bg-brand-50 ring-2 ring-brand-500/20'
                                  : 'border-slate-200 hover:border-slate-300 bg-white'
                              }`}
                            >
                              <div className="text-[10px] font-bold text-slate-400 mb-1">
                                {fontItem.label}
                              </div>
                              <div
                                style={{
                                  fontFamily: fontItem.font,
                                  color: inkColor,
                                  fontStyle: 'italic',
                                }}
                                className="text-xl font-bold truncate"
                              >
                                {typedName || 'Signature'}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {sigMode === 'upload' && (
                  <div className="space-y-3">
                    <label className="border-2 border-dashed border-slate-300 hover:border-brand-500 rounded-2xl p-6 text-center cursor-pointer flex flex-col items-center justify-center transition bg-slate-50/60 block">
                      <Upload className="w-8 h-8 text-slate-400 mb-2" />
                      <span className="text-xs font-bold text-slate-800">
                        Upload Signature or Stamp Image
                      </span>
                      <span className="text-[11px] text-slate-400 mt-0.5">
                        PNG with transparent background recommended
                      </span>
                      <input
                        type="file"
                        accept="image/png, image/jpeg, image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          const reader = new FileReader();
                          reader.onload = (re) => {
                            if (typeof re.target?.result === 'string') {
                              setUploadedSigUrl(re.target.result);
                            }
                          };
                          reader.readAsDataURL(f);
                        }}
                      />
                    </label>

                    {uploadedSigUrl && (
                      <div className="p-3 bg-slate-100 rounded-xl flex items-center justify-between border border-slate-200">
                        <img
                          src={uploadedSigUrl}
                          alt="Signature Preview"
                          className="h-10 object-contain max-w-[200px]"
                        />
                        <button
                          type="button"
                          onClick={() => setUploadedSigUrl(null)}
                          className="text-xs text-rose-600 hover:underline font-bold"
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowSigModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200/80 transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handlePlaceSignature()}
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-brand-600 hover:bg-brand-700 text-white shadow-md shadow-brand-500/20 transition cursor-pointer"
                >
                  Place Signature on Document
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ══════════════════════════════════════════════════════════════════════
          SUCCESS DOWNLOAD DIALOG
      ══════════════════════════════════════════════════════════════════════ */}
      <AnimatePresence>
        {downloadResult && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-md w-full p-6 text-center space-y-4"
            >
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto border border-emerald-200">
                <Check className="w-7 h-7 stroke-[3]" />
              </div>

              <div className="space-y-1">
                <h3 className="text-base font-extrabold text-slate-900">
                  Document Successfully Edited & Flattened!
                </h3>
                <p className="text-xs text-slate-500">
                  All text modifications, replacements, signatures, and form markings have been cleanly baked into your PDF.
                </p>
              </div>

              <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200 text-left text-xs space-y-1 font-mono">
                <div className="flex justify-between text-slate-700">
                  <span className="text-slate-400">File:</span>
                  <span className="font-bold truncate max-w-[200px]">{downloadResult.filename}</span>
                </div>
                <div className="flex justify-between text-slate-700">
                  <span className="text-slate-400">Size:</span>
                  <span>{(downloadResult.size / 1024).toFixed(0)} KB</span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => downloadFile(downloadResult.download_url, downloadResult.filename)}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md shadow-emerald-600/20 flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Again</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDownloadResult(null)}
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition"
                >
                  Continue Editing
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default PDFSignatureStudioPage;
