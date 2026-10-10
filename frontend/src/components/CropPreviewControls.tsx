import React, { useState, useEffect, useRef } from 'react';
import {
  Scissors,
  Crop,
  RotateCcw,
  Sparkles,
  Loader2,
  Sliders,
  Check,
  Move,
  Maximize2,
  Square,
  Smartphone,
  Monitor,
  Image as ImageIcon,
  FileText,
  HardDrive,
} from 'lucide-react';
import apiClient from '@/api/client';

export interface CropMargins {
  uniform: boolean;
  globalMargin: number; // in points
  top: number;
  bottom: number;
  left: number;
  right: number;
  enableTargetSize?: boolean;
  targetSizeInput?: string;
  targetUnit?: 'KB' | 'MB';
}

export interface CropPreviewControlsProps {
  file: File | null;
  margins: CropMargins;
  onChange: React.Dispatch<React.SetStateAction<CropMargins>>;
  pageSize?: { width: number; height: number };
  onPageSizeChange?: (size: { width: number; height: number }) => void;
  onlyPreview?: boolean;
  onlyControls?: boolean;
}

const ASPECT_RATIO_PRESETS = [
  { id: 'free', label: 'Freeform', icon: Maximize2, ratio: null, desc: 'Drag handles freely' },
  { id: '1:1', label: '1:1 Square', icon: Square, ratio: 1, desc: 'Avatar / Instagram' },
  { id: '4:3', label: '4:3 Standard', icon: ImageIcon, ratio: 4 / 3, desc: 'Classic photo / Slide' },
  { id: '16:9', label: '16:9 Wide', icon: Monitor, ratio: 16 / 9, desc: 'HD Widescreen / Video' },
  { id: '9:16', label: '9:16 Story', icon: Smartphone, ratio: 9 / 16, desc: 'Mobile / Reels / Shorts' },
  { id: '3:2', label: '3:2 Photo', icon: ImageIcon, ratio: 3 / 2, desc: 'Classic 35mm photo' },
  { id: 'a4', label: 'A4 Document', icon: FileText, ratio: 1 / 1.414, desc: 'Standard ISO document' },
  { id: 'custom', label: 'Custom Size', icon: Sliders, ratio: null, desc: 'Exact dimensions & size' },
];

const TARGET_SIZE_PRESETS = [
  { value: 50, unit: 'KB' as const, label: '50 KB', desc: 'Passport / Govt' },
  { value: 100, unit: 'KB' as const, label: '100 KB', desc: 'UPSC & Portals' },
  { value: 200, unit: 'KB' as const, label: '200 KB', desc: 'Job & Visa' },
  { value: 500, unit: 'KB' as const, label: '500 KB', desc: 'Email Standard' },
  { value: 1, unit: 'MB' as const, label: '1 MB', desc: 'High Quality' },
  { value: 2, unit: 'MB' as const, label: '2 MB', desc: 'Print Ready' },
];

export const CropPreviewControls: React.FC<CropPreviewControlsProps> = ({
  file,
  margins,
  onChange,
  pageSize: propPageSize,
  onPageSizeChange,
  onlyPreview = false,
  onlyControls = false,
}) => {
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  const [isRendering, setIsRendering] = useState(false);
  const [internalPageSize, setInternalPageSize] = useState<{ width: number; height: number }>({ width: 595, height: 842 });
  const [activeRatio, setActiveRatio] = useState<string | null>('free');
  const [showEdgeTrims, setShowEdgeTrims] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    active: boolean;
    handle: string;
    startX: number;
    startY: number;
    startMargins: CropMargins;
  }>({
    active: false,
    handle: '',
    startX: 0,
    startY: 0,
    startMargins: margins,
  });

  const pageSize = propPageSize || internalPageSize;

  const updatePageSize = (newSize: { width: number; height: number }) => {
    setInternalPageSize(newSize);
    if (onPageSizeChange) {
      onPageSizeChange(newSize);
    }
  };

  useEffect(() => {
    if (!file) {
      setPreviewSrc(null);
      return;
    }

    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    let blobUrl: string | null = null;

    if (!isPdf) {
      // Photo / image file: preview instantly
      blobUrl = URL.createObjectURL(file);
      setPreviewSrc(blobUrl);
      setIsRendering(false);

      const img = new Image();
      img.src = blobUrl;
      img.onload = () => {
        if (img.naturalWidth && img.naturalHeight) {
          const aspect = img.naturalWidth / img.naturalHeight;
          if (aspect >= 1) {
            updatePageSize({ width: 842, height: Math.round(842 / aspect) });
          } else {
            updatePageSize({ width: 595, height: Math.round(595 / aspect) });
          }
        }
      };
    } else {
      // PDF file: create fallback blob url and render page 1
      blobUrl = URL.createObjectURL(file);
      setPreviewSrc(blobUrl);
      setIsRendering(true);

      const fd = new FormData();
      fd.append('file', file);
      fd.append('dpi', '120');
      fd.append('max_pages', '1');

      apiClient
        .post('/pdf/render-preview', fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
        .then((res) => {
          if (res.data?.pages?.[0]?.image_data) {
            setPreviewSrc(res.data.pages[0].image_data);
          }
        })
        .catch(() => {
          // Keep blob URL as fallback
        })
        .finally(() => {
          setIsRendering(false);
        });
    }

    return () => {
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
      }
    };
  }, [file]);

  // Margin values in points
  const effTop = margins.uniform ? margins.globalMargin : margins.top;
  const effBottom = margins.uniform ? margins.globalMargin : margins.bottom;
  const effLeft = margins.uniform ? margins.globalMargin : margins.left;
  const effRight = margins.uniform ? margins.globalMargin : margins.right;

  // Percentage calculations for responsive overlay
  const topPct = Math.min(45, (effTop / pageSize.height) * 100);
  const bottomPct = Math.min(45, (effBottom / pageSize.height) * 100);
  const leftPct = Math.min(45, (effLeft / pageSize.width) * 100);
  const rightPct = Math.min(45, (effRight / pageSize.width) * 100);

  const keptWidth = Math.max(20, Math.round(pageSize.width - effLeft - effRight));
  const keptHeight = Math.max(20, Math.round(pageSize.height - effTop - effBottom));
  const keptPct = Math.max(5, Math.min(100, Math.round((keptWidth * keptHeight) / (pageSize.width * pageSize.height) * 100)));

  // Target Size accessors
  const targetSizeInput = margins.targetSizeInput || '200';
  const targetUnit = margins.targetUnit || 'KB';

  const effectiveTargetKb: number = (() => {
    const parsed = parseFloat(targetSizeInput);
    if (isNaN(parsed) || parsed <= 0) return 200;
    if (targetUnit === 'MB') {
      return Math.max(50, Math.round(parsed * 1024));
    }
    return Math.max(25, Math.round(parsed));
  })();

  const displayTargetSize = effectiveTargetKb >= 1024
    ? `${(effectiveTargetKb / 1024).toFixed(1)} MB`
    : `${effectiveTargetKb} KB`;

  const applyAspectRatioPreset = (presetId: string, ratio: number | null) => {
    setActiveRatio(presetId);
    if (presetId === 'custom' || ratio === null) return;

    const curWidth = pageSize.width;
    const curHeight = pageSize.height;
    const curAspect = curWidth / curHeight;

    let targetW: number;
    let targetH: number;

    if (curAspect > ratio) {
      targetH = Math.round(curHeight * 0.92);
      targetW = Math.round(targetH * ratio);
    } else {
      targetW = Math.round(curWidth * 0.92);
      targetH = Math.round(targetW / ratio);
    }

    const hMargin = Math.max(0, Math.round((curWidth - targetW) / 2));
    const vMargin = Math.max(0, Math.round((curHeight - targetH) / 2));

    onChange((prev) => ({
      ...prev,
      uniform: false,
      globalMargin: Math.min(hMargin, vMargin),
      top: vMargin,
      bottom: vMargin,
      left: hMargin,
      right: hMargin,
    }));
  };

  const handleCustomWidthChange = (val: number) => {
    const clampedW = Math.max(20, Math.min(pageSize.width, val));
    const hMargin = Math.max(0, Math.round((pageSize.width - clampedW) / 2));
    setActiveRatio('custom');
    onChange((prev) => ({
      ...prev,
      uniform: false,
      left: hMargin,
      right: hMargin,
    }));
  };

  const handleCustomHeightChange = (val: number) => {
    const clampedH = Math.max(20, Math.min(pageSize.height, val));
    const vMargin = Math.max(0, Math.round((pageSize.height - clampedH) / 2));
    setActiveRatio('custom');
    onChange((prev) => ({
      ...prev,
      uniform: false,
      top: vMargin,
      bottom: vMargin,
    }));
  };

  const handleCenterCrop = () => {
    const hMargin = Math.max(0, Math.round((pageSize.width - keptWidth) / 2));
    const vMargin = Math.max(0, Math.round((pageSize.height - keptHeight) / 2));
    onChange((prev) => ({
      ...prev,
      uniform: false,
      top: vMargin,
      bottom: vMargin,
      left: hMargin,
      right: hMargin,
    }));
  };

  const handleFitFull = () => {
    setActiveRatio('free');
    onChange((prev) => ({
      ...prev,
      uniform: true,
      globalMargin: 0,
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
    }));
  };

  const handleEdgeChange = (edge: 'top' | 'bottom' | 'left' | 'right', val: number) => {
    const clamped = Math.max(0, val);
    setActiveRatio('custom');
    onChange((prev) => ({
      ...prev,
      uniform: false,
      [edge]: clamped,
    }));
  };

  const resetAll = () => {
    setActiveRatio('free');
    const std = 36;
    onChange((prev) => ({
      ...prev,
      uniform: true,
      globalMargin: std,
      top: std,
      bottom: std,
      left: std,
      right: std,
    }));
  };

  // ─── Target Size Handlers ───────────────────────────────────────────────────
  const handleUnitToggle = (newUnit: 'KB' | 'MB') => {
    if (newUnit === targetUnit) return;
    const currentNum = parseFloat(targetSizeInput);
    let nextInput = '200';
    if (newUnit === 'MB') {
      if (!isNaN(currentNum) && currentNum > 0) {
        const inMb = Number((currentNum / 1024).toFixed(2));
        nextInput = String(inMb > 0 ? inMb : 0.5);
      } else {
        nextInput = '1';
      }
    } else {
      if (!isNaN(currentNum) && currentNum > 0) {
        const inKb = Math.round(currentNum * 1024);
        nextInput = String(Math.max(25, inKb));
      } else {
        nextInput = '200';
      }
    }
    onChange((prev) => ({
      ...prev,
      enableTargetSize: true,
      targetUnit: newUnit,
      targetSizeInput: nextInput,
    }));
  };

  const selectTargetPreset = (value: number, unit: 'KB' | 'MB') => {
    onChange((prev) => ({
      ...prev,
      enableTargetSize: true,
      targetUnit: unit,
      targetSizeInput: String(value),
    }));
  };

  const adjustTargetSize = (delta: number) => {
    const curr = parseFloat(targetSizeInput) || (targetUnit === 'MB' ? 1 : 200);
    let updated: string;
    if (targetUnit === 'MB') {
      const val = Math.max(0.1, Number((curr + delta).toFixed(1)));
      updated = String(val);
    } else {
      const val = Math.max(25, Math.round(curr + delta));
      updated = String(val);
    }
    onChange((prev) => ({
      ...prev,
      enableTargetSize: true,
      targetSizeInput: updated,
    }));
  };

  // ─── Pointer Drag-to-Crop Handlers ──────────────────────────────────────────
  const handlePointerDown = (handle: string, e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    dragRef.current = {
      active: true,
      handle,
      startX: e.clientX,
      startY: e.clientY,
      startMargins: {
        ...margins,
        uniform: false,
        globalMargin: margins.globalMargin,
        top: effTop,
        bottom: effBottom,
        left: effLeft,
        right: effRight,
      },
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current.active) return;
    const { handle, startX, startY, startMargins } = dragRef.current;

    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const scaleX = pageSize.width / rect.width;
    const scaleY = pageSize.height / rect.height;

    const deltaX = (e.clientX - startX) * scaleX;
    const deltaY = (e.clientY - startY) * scaleY;

    let newTop = startMargins.top;
    let newBottom = startMargins.bottom;
    let newLeft = startMargins.left;
    let newRight = startMargins.right;

    const minDim = 25; // minimum points to keep

    if (handle === 'move') {
      const boxW = pageSize.width - startMargins.left - startMargins.right;
      const boxH = pageSize.height - startMargins.top - startMargins.bottom;

      newLeft = Math.max(0, Math.min(pageSize.width - boxW, startMargins.left + deltaX));
      newRight = pageSize.width - boxW - newLeft;

      newTop = Math.max(0, Math.min(pageSize.height - boxH, startMargins.top + deltaY));
      newBottom = pageSize.height - boxH - newTop;
    } else {
      if (handle.includes('n')) {
        const maxTop = pageSize.height - startMargins.bottom - minDim;
        newTop = Math.max(0, Math.min(maxTop, startMargins.top + deltaY));
      }
      if (handle.includes('s')) {
        const maxBottom = pageSize.height - startMargins.top - minDim;
        newBottom = Math.max(0, Math.min(maxBottom, startMargins.bottom - deltaY));
      }
      if (handle.includes('w')) {
        const maxLeft = pageSize.width - startMargins.right - minDim;
        newLeft = Math.max(0, Math.min(maxLeft, startMargins.left + deltaX));
      }
      if (handle.includes('e')) {
        const maxRight = pageSize.width - startMargins.left - minDim;
        newRight = Math.max(0, Math.min(maxRight, startMargins.right - deltaX));
      }
    }

    setActiveRatio('custom');
    onChange((prev) => ({
      ...prev,
      uniform: false,
      top: Math.round(newTop),
      bottom: Math.round(newBottom),
      left: Math.round(newLeft),
      right: Math.round(newRight),
    }));
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (dragRef.current.active) {
      dragRef.current.active = false;
      try {
        (e.target as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  // ─── Preview Element (Interactive Visual Document Frame) ─────────────────────
  const previewElement = (
    <div className="bg-white border border-slate-200/90 rounded-2xl shadow-xs overflow-hidden">
      {/* Top Action Bar */}
      <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shadow-xs">
            <Crop className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
              <span>Interactive Crop Canvas</span>
              <span className="text-[10px] font-semibold text-blue-600 bg-blue-50 border border-blue-200/70 px-1.5 py-0.2 rounded-md">
                Tactile Handles
              </span>
            </h4>
            <p className="text-[11px] text-slate-500 font-medium">
              Drag handles or edit custom dimensions below
            </p>
          </div>
        </div>

        {file && (
          <div className="flex items-center gap-2">
            <span className="text-xs px-2.5 py-1 rounded-full font-mono bg-blue-50 text-blue-700 border border-blue-200 flex items-center gap-1.5 shadow-2xs font-semibold">
              <Sparkles className="w-3 h-3 text-blue-600" />
              Retained: {keptPct}%
            </span>
            <button
              type="button"
              onClick={resetAll}
              title="Reset crop area to standard margins"
              className="px-2.5 py-1 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-white hover:bg-slate-100 rounded-lg border border-slate-200 shadow-2xs transition-colors flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Reset</span>
            </button>
          </div>
        )}
      </div>

      {/* Viewport Frame */}
      <div
        className="min-h-[360px] sm:min-h-[440px] bg-slate-950 rounded-b-2xl border-t border-slate-800 p-4 sm:p-6 relative flex flex-col items-center justify-center overflow-hidden"
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      >
        {/* Subtle Blueprint Dot Grid Pattern */}
        <div
          className="absolute inset-0 opacity-[0.14] pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(#94a3b8 1.2px, transparent 1.2px)',
            backgroundSize: '20px 20px',
          }}
        />

        {isRendering && (
          <div className="absolute inset-0 z-40 bg-slate-950/80 backdrop-blur-sm flex flex-col items-center justify-center gap-2">
            <Loader2 className="w-7 h-7 text-blue-400 animate-spin" />
            <p className="text-xs text-blue-200 font-medium">Rendering document preview...</p>
          </div>
        )}

        {!file ? (
          /* Empty State Placeholder */
          <div className="text-center p-8 max-w-md mx-auto space-y-4 z-10">
            <div className="w-16 h-16 rounded-2xl bg-white/10 border border-white/10 text-blue-300 flex items-center justify-center mx-auto shadow-inner">
              <Crop className="w-8 h-8 opacity-90" />
            </div>
            <div>
              <h5 className="text-base font-bold text-white">No Document or Photo Uploaded</h5>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                Drag and drop or select a PDF document or photo (JPG, PNG, WEBP) to preview real-time crop framing and tactile drag handles.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              <span className="text-[11px] font-medium px-2.5 py-1 rounded-md bg-white/10 text-slate-200 border border-white/10">
                📄 Multi-page PDF
              </span>
              <span className="text-[11px] font-medium px-2.5 py-1 rounded-md bg-white/10 text-slate-200 border border-white/10">
                🖼️ High-Res Photos
              </span>
              <span className="text-[11px] font-medium px-2.5 py-1 rounded-md bg-white/10 text-slate-200 border border-white/10">
                ✂️ Custom KB / MB
              </span>
            </div>
          </div>
        ) : (
          /* Active Document / Photo Preview Frame with Interactive Drag Handles */
          <div className="relative flex flex-col items-center justify-center w-full">
            <div
              ref={containerRef}
              className="relative inline-block max-h-[380px] max-w-full rounded-lg overflow-hidden shadow-2xl border border-slate-700 bg-white selection:none"
              style={{
                aspectRatio: `${pageSize.width} / ${pageSize.height}`,
              }}
            >
              {/* Document / Photo Content */}
              {previewSrc ? (
                <img
                  src={previewSrc}
                  alt="Crop Preview"
                  className="w-full h-full object-contain block max-h-[380px] select-none pointer-events-none"
                />
              ) : (
                <div className="w-64 h-80 bg-slate-100 flex items-center justify-center text-slate-400 text-xs font-medium">
                  Loading preview...
                </div>
              )}

              {/* ── Interactive Shaded Margin Bands Overlay ── */}
              {topPct > 0 && (
                <div
                  className="absolute left-0 right-0 top-0 bg-slate-950/65 backdrop-blur-[1px] border-b border-dashed border-rose-400/80 z-10 transition-all duration-75 flex items-center justify-center"
                  style={{ height: `${topPct}%` }}
                >
                  <span className="text-[10px] font-mono text-rose-200 bg-slate-900/90 px-1.5 py-0.5 rounded shadow-xs border border-rose-500/40">
                    Top: {effTop} pt
                  </span>
                </div>
              )}

              {bottomPct > 0 && (
                <div
                  className="absolute left-0 right-0 bottom-0 bg-slate-950/65 backdrop-blur-[1px] border-t border-dashed border-rose-400/80 z-10 transition-all duration-75 flex items-center justify-center"
                  style={{ height: `${bottomPct}%` }}
                >
                  <span className="text-[10px] font-mono text-rose-200 bg-slate-900/90 px-1.5 py-0.5 rounded shadow-xs border border-rose-500/40">
                    Bottom: {effBottom} pt
                  </span>
                </div>
              )}

              {leftPct > 0 && (
                <div
                  className="absolute left-0 bg-slate-950/65 backdrop-blur-[1px] border-r border-dashed border-rose-400/80 z-10 transition-all duration-75 flex items-center justify-center"
                  style={{
                    top: `${topPct}%`,
                    bottom: `${bottomPct}%`,
                    width: `${leftPct}%`,
                  }}
                >
                  <span className="text-[10px] font-mono text-rose-200 bg-slate-900/90 px-1 py-0.5 rounded shadow-xs border border-rose-500/40 transform -rotate-90">
                    {effLeft}pt
                  </span>
                </div>
              )}

              {rightPct > 0 && (
                <div
                  className="absolute right-0 bg-slate-950/65 backdrop-blur-[1px] border-l border-dashed border-rose-400/80 z-10 transition-all duration-75 flex items-center justify-center"
                  style={{
                    top: `${topPct}%`,
                    bottom: `${bottomPct}%`,
                    width: `${rightPct}%`,
                  }}
                >
                  <span className="text-[10px] font-mono text-rose-200 bg-slate-900/90 px-1 py-0.5 rounded shadow-xs border border-rose-500/40 transform rotate-90">
                    {effRight}pt
                  </span>
                </div>
              )}

              {/* ── Retained Content Crop Boundary Box ── */}
              <div
                className="absolute z-20 transition-all duration-75"
                style={{
                  top: `${topPct}%`,
                  bottom: `${bottomPct}%`,
                  left: `${leftPct}%`,
                  right: `${rightPct}%`,
                }}
              >
                {/* Glowing crop border */}
                <div className="absolute inset-0 border-2 border-dashed border-blue-400 shadow-[0_0_12px_rgba(59,130,246,0.5)] pointer-events-none" />

                {/* Classic Corner Guides */}
                <div className="absolute -top-1 -left-1 w-3.5 h-3.5 border-t-2 border-l-2 border-white shadow-sm pointer-events-none" />
                <div className="absolute -top-1 -right-1 w-3.5 h-3.5 border-t-2 border-r-2 border-white shadow-sm pointer-events-none" />
                <div className="absolute -bottom-1 -left-1 w-3.5 h-3.5 border-b-2 border-l-2 border-white shadow-sm pointer-events-none" />
                <div className="absolute -bottom-1 -right-1 w-3.5 h-3.5 border-b-2 border-r-2 border-white shadow-sm pointer-events-none" />

                {/* ── Corner Drag Handles ── */}
                <div
                  onPointerDown={(e) => handlePointerDown('nw', e)}
                  title="Drag top-left corner"
                  className="absolute -top-2 -left-2 w-4 h-4 bg-white border-2 border-blue-600 rounded-xs shadow-md cursor-nwse-resize hover:scale-125 transition-transform z-30"
                />
                <div
                  onPointerDown={(e) => handlePointerDown('ne', e)}
                  title="Drag top-right corner"
                  className="absolute -top-2 -right-2 w-4 h-4 bg-white border-2 border-blue-600 rounded-xs shadow-md cursor-nesw-resize hover:scale-125 transition-transform z-30"
                />
                <div
                  onPointerDown={(e) => handlePointerDown('sw', e)}
                  title="Drag bottom-left corner"
                  className="absolute -bottom-2 -left-2 w-4 h-4 bg-white border-2 border-blue-600 rounded-xs shadow-md cursor-nesw-resize hover:scale-125 transition-transform z-30"
                />
                <div
                  onPointerDown={(e) => handlePointerDown('se', e)}
                  title="Drag bottom-right corner"
                  className="absolute -bottom-2 -right-2 w-4 h-4 bg-white border-2 border-blue-600 rounded-xs shadow-md cursor-nwse-resize hover:scale-125 transition-transform z-30"
                />

                {/* ── Edge Drag Handles ── */}
                <div
                  onPointerDown={(e) => handlePointerDown('n', e)}
                  title="Drag top margin"
                  className="absolute -top-2 left-1/2 -translate-x-1/2 w-7 h-3.5 bg-white border-2 border-blue-600 rounded-full shadow-md cursor-ns-resize hover:scale-110 transition-transform z-30 flex items-center justify-center"
                >
                  <div className="w-2.5 h-0.5 bg-blue-600 rounded-full" />
                </div>
                <div
                  onPointerDown={(e) => handlePointerDown('s', e)}
                  title="Drag bottom margin"
                  className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-7 h-3.5 bg-white border-2 border-blue-600 rounded-full shadow-md cursor-ns-resize hover:scale-110 transition-transform z-30 flex items-center justify-center"
                >
                  <div className="w-2.5 h-0.5 bg-blue-600 rounded-full" />
                </div>
                <div
                  onPointerDown={(e) => handlePointerDown('w', e)}
                  title="Drag left margin"
                  className="absolute -left-2 top-1/2 -translate-y-1/2 h-7 w-3.5 bg-white border-2 border-blue-600 rounded-full shadow-md cursor-ew-resize hover:scale-110 transition-transform z-30 flex items-center justify-center"
                >
                  <div className="h-2.5 w-0.5 bg-blue-600 rounded-full" />
                </div>
                <div
                  onPointerDown={(e) => handlePointerDown('e', e)}
                  title="Drag right margin"
                  className="absolute -right-2 top-1/2 -translate-y-1/2 h-7 w-3.5 bg-white border-2 border-blue-600 rounded-full shadow-md cursor-ew-resize hover:scale-110 transition-transform z-30 flex items-center justify-center"
                >
                  <div className="h-2.5 w-0.5 bg-blue-600 rounded-full" />
                </div>

                {/* Center Move Handle */}
                <div
                  onPointerDown={(e) => handlePointerDown('move', e)}
                  title="Drag to reposition crop area"
                  className="absolute inset-4 cursor-move flex items-center justify-center group pointer-events-auto"
                >
                  <span className="text-[11px] font-semibold bg-slate-900/90 text-white px-2.5 py-1 rounded-md border border-blue-400/50 shadow-lg backdrop-blur-sm opacity-0 group-hover:opacity-100 sm:opacity-90 transition-opacity flex items-center gap-1.5">
                    <Move className="w-3 h-3 text-blue-400" />
                    <span>{keptWidth} × {keptHeight} pt</span>
                  </span>
                </div>
              </div>
            </div>

            {/* Bottom Dimension Readout Pill */}
            <div className="mt-3 flex items-center justify-center gap-2 text-[11px] font-mono text-slate-300">
              <span className="bg-slate-800/80 px-2.5 py-1 rounded-md border border-slate-700">
                Original: {pageSize.width} × {pageSize.height} pt
              </span>
              <span>→</span>
              <span className="bg-blue-950/80 text-blue-300 px-2.5 py-1 rounded-md border border-blue-800/80 font-bold">
                Cropped: {keptWidth} × {keptHeight} pt
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  // ─── Control Deck (Options & Configuration) ─────────────────────────────────
  const controlsElement = (
    <div className="space-y-4 text-slate-800">
      {/* 1. Aspect Ratio Presets (2x4 Grid with 8 slots) */}
        <div>
          <div className="flex items-center justify-between mb-2.5">
            <label className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
              <Crop className="w-3.5 h-3.5 text-blue-600" />
              <span>Aspect Ratio Presets</span>
            </label>
            <span className="text-[11px] text-slate-500 font-medium">
              Crop to standard frame
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {ASPECT_RATIO_PRESETS.map((preset) => {
              const IconComponent = preset.icon;
              const active = activeRatio === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyAspectRatioPreset(preset.id, preset.ratio)}
                  className={`flex flex-col items-start p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    active
                      ? 'bg-blue-50/80 border-blue-500 text-blue-700 ring-2 ring-blue-500/20 font-bold shadow-xs'
                      : 'bg-white hover:bg-slate-50/80 border-slate-200 text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span className="text-xs font-bold flex items-center gap-1.5">
                      <IconComponent className="w-3.5 h-3.5 text-blue-600" />
                      {preset.label}
                    </span>
                    {active && <Check className="w-3.5 h-3.5 text-blue-600" />}
                  </div>
                  <span className="text-[10px] text-slate-500 mt-1 line-clamp-1">
                    {preset.desc}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. REPLACED PORTION: ADD CUSTOM PLACE (Custom Dimensions & Custom KB / MB) */}
        <div className="pt-3 border-t border-slate-200/90 space-y-3.5">
          {/* Section A: Custom Dimensions (Width × Height) */}
          <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 border border-blue-200/80 flex items-center justify-center">
                  <Sliders className="w-3.5 h-3.5" />
                </div>
                <div>
                  <h5 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Custom Dimensions (Crop Area)
                  </h5>
                  <p className="text-[11px] text-slate-500">
                    Set exact crop width and height in points (1 pt ≈ 0.35 mm)
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-mono font-bold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-lg border border-blue-200 shadow-2xs">
                {keptWidth} × {keptHeight} pt
              </span>
            </div>

            {/* Width & Height Inputs */}
            <div className="grid grid-cols-2 gap-3">
              {/* Width Input */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                    Width
                  </label>
                  <span className="text-[10px] font-mono text-slate-400">
                    ≈ {Math.round(keptWidth * 0.352778)} mm
                  </span>
                </div>
                <div className="relative flex items-center">
                  <input
                    type="number"
                    min={20}
                    max={pageSize.width}
                    value={keptWidth}
                    onChange={(e) => handleCustomWidthChange(Number(e.target.value))}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 shadow-2xs"
                  />
                  <span className="absolute right-2.5 text-[10px] font-mono text-slate-400">pt</span>
                </div>
                <div className="flex items-center gap-1 mt-1.5">
                  {[-20, -10, +10, +20].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => handleCustomWidthChange(keptWidth + d)}
                      className="flex-1 py-0.5 text-[10px] font-mono font-medium rounded bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                    >
                      {d > 0 ? `+${d}` : d}
                    </button>
                  ))}
                </div>
              </div>

              {/* Height Input */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                    Height
                  </label>
                  <span className="text-[10px] font-mono text-slate-400">
                    ≈ {Math.round(keptHeight * 0.352778)} mm
                  </span>
                </div>
                <div className="relative flex items-center">
                  <input
                    type="number"
                    min={20}
                    max={pageSize.height}
                    value={keptHeight}
                    onChange={(e) => handleCustomHeightChange(Number(e.target.value))}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 shadow-2xs"
                  />
                  <span className="absolute right-2.5 text-[10px] font-mono text-slate-400">pt</span>
                </div>
                <div className="flex items-center gap-1 mt-1.5">
                  {[-20, -10, +10, +20].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => handleCustomHeightChange(keptHeight + d)}
                      className="flex-1 py-0.5 text-[10px] font-mono font-medium rounded bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                    >
                      {d > 0 ? `+${d}` : d}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Quick Dimension Actions */}
            <div className="flex flex-wrap items-center justify-between pt-1 gap-2 border-t border-slate-200/60 text-xs">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCenterCrop}
                  className="px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-100 rounded-lg border border-slate-200 shadow-2xs transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <Move className="w-3 h-3 text-blue-600" />
                  <span>Center Crop</span>
                </button>
                <button
                  type="button"
                  onClick={handleFitFull}
                  className="px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-100 rounded-lg border border-slate-200 shadow-2xs transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <Maximize2 className="w-3 h-3 text-blue-600" />
                  <span>Fit Full Page</span>
                </button>
              </div>

              <span className="text-[11px] text-slate-500 font-mono">
                Page: {pageSize.width} × {pageSize.height} pt
              </span>
            </div>
          </div>

          {/* Section B: Target Output File Size (Custom KB / MB) */}
          <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 border border-blue-200/80 flex items-center justify-center">
                  <HardDrive className="w-3.5 h-3.5" />
                </div>
                <div>
                  <h5 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Target File Size (Custom KB / MB)
                  </h5>
                  <p className="text-[11px] text-slate-500">
                    Compress cropped file to exact size limit
                  </p>
                </div>
              </div>

              <span className="text-[11px] font-mono font-bold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-lg border border-blue-200 shadow-2xs">
                Target: ≤ {displayTargetSize}
              </span>
            </div>

            {/* Quick Size Presets Grid */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Quick Size Presets
              </span>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                {TARGET_SIZE_PRESETS.map((p) => {
                  const isSelected =
                    targetUnit === p.unit && parseFloat(targetSizeInput) === p.value;
                  return (
                    <button
                      key={`${p.value}-${p.unit}`}
                      type="button"
                      onClick={() => selectTargetPreset(p.value, p.unit)}
                      className={`py-2 px-1.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center ${
                        isSelected
                          ? 'bg-blue-50 border-blue-500 text-blue-700 ring-2 ring-blue-500/20 font-bold shadow-2xs'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      <span className="text-xs font-extrabold font-mono leading-tight">{p.label}</span>
                      <span className="text-[9px] text-slate-400 mt-0.5 line-clamp-1">{p.desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Custom Input with KB / MB Selector */}
            <div className="p-3 rounded-xl bg-white border border-slate-200/90 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-800">Custom Target Limit</span>
                <span className="text-slate-500 font-mono text-[11px]">
                  ≈ {targetUnit === 'MB' ? `${Math.round(parseFloat(targetSizeInput || '1') * 1024)} KB` : `${(parseFloat(targetSizeInput || '200') / 1024).toFixed(2)} MB`}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <input
                    id="crop-custom-target-input"
                    type="text"
                    inputMode="decimal"
                    value={targetSizeInput}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (/^\d*\.?\d*$/.test(val)) {
                        onChange((prev) => ({
                          ...prev,
                          enableTargetSize: true,
                          targetSizeInput: val,
                        }));
                      }
                    }}
                    onBlur={() => {
                      if (!targetSizeInput || parseFloat(targetSizeInput) <= 0) {
                        onChange((prev) => ({
                          ...prev,
                          enableTargetSize: true,
                          targetSizeInput: targetUnit === 'MB' ? '1' : '200',
                        }));
                      }
                    }}
                    placeholder={targetUnit === 'MB' ? 'e.g. 1.0' : 'e.g. 200'}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-sm font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 shadow-2xs"
                  />
                </div>

                {/* KB / MB Switch Pills */}
                <div className="flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs font-bold shadow-2xs">
                  <button
                    type="button"
                    id="crop-btn-unit-kb"
                    onClick={() => handleUnitToggle('KB')}
                    className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                      targetUnit === 'KB'
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    KB
                  </button>
                  <button
                    type="button"
                    id="crop-btn-unit-mb"
                    onClick={() => handleUnitToggle('MB')}
                    className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                      targetUnit === 'MB'
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    MB
                  </button>
                </div>
              </div>

              {/* Adjustment Stepper Buttons */}
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-[11px] text-slate-500 font-medium mr-1">Fine-tune:</span>
                {(targetUnit === 'KB' ? [-50, -25, +25, +50] : [-1, -0.5, +0.5, +1]).map((delta) => (
                  <button
                    key={delta}
                    type="button"
                    onClick={() => adjustTargetSize(delta)}
                    className="px-2.5 py-1 text-[11px] font-mono font-semibold rounded-lg bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer shadow-2xs"
                  >
                    {delta > 0 ? `+${delta}` : delta} {targetUnit}
                  </button>
                ))}
              </div>

              <p className="text-[11px] text-slate-500 leading-relaxed pt-0.5">
                💡 The cropped output will be automatically compressed to stay strictly within your target file size limit.
              </p>
            </div>
          </div>

          {/* Section C: Optional Collapsible Advanced Edge Trims */}
          <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
            <button
              type="button"
              onClick={() => setShowEdgeTrims(!showEdgeTrims)}
              className="w-full px-3.5 py-2 flex items-center justify-between text-xs font-semibold text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <Scissors className="w-3.5 h-3.5 text-slate-500" />
                <span>Advanced: Edge Margin Numbers</span>
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                T:{effTop} B:{effBottom} L:{effLeft} R:{effRight} pt {showEdgeTrims ? '▲' : '▼'}
              </span>
            </button>
            {showEdgeTrims && (
              <div className="p-3 border-t border-slate-100 bg-slate-50/50 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Top (pt)</label>
                  <input
                    type="number"
                    min={0}
                    value={effTop}
                    onChange={(e) => handleEdgeChange('top', Number(e.target.value))}
                    className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Bottom (pt)</label>
                  <input
                    type="number"
                    min={0}
                    value={effBottom}
                    onChange={(e) => handleEdgeChange('bottom', Number(e.target.value))}
                    className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Left (pt)</label>
                  <input
                    type="number"
                    min={0}
                    value={effLeft}
                    onChange={(e) => handleEdgeChange('left', Number(e.target.value))}
                    className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Right (pt)</label>
                  <input
                    type="number"
                    min={0}
                    value={effRight}
                    onChange={(e) => handleEdgeChange('right', Number(e.target.value))}
                    className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-mono font-bold"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );

  if (onlyPreview) return previewElement;
  if (onlyControls) return controlsElement;

  return (
    <div className="space-y-5" data-testid="crop-preview-studio">
      {previewElement}
      {controlsElement}
    </div>
  );
};

export default CropPreviewControls;
