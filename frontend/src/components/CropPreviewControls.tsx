import React, { useState, useEffect } from 'react';
import {
  Scissors,
  Crop,
  Lock,
  Unlock,
  RotateCcw,
  Sparkles,
  Loader2,
  Sliders,
  Check,
} from 'lucide-react';
import apiClient from '@/api/client';

export interface CropMargins {
  uniform: boolean;
  globalMargin: number; // in points
  top: number;
  bottom: number;
  left: number;
  right: number;
}

interface CropPreviewControlsProps {
  file: File | null;
  margins: CropMargins;
  onChange: React.Dispatch<React.SetStateAction<CropMargins>>;
  onlyPreview?: boolean;
  onlyControls?: boolean;
}

const MARGIN_PRESETS = [
  { id: 'none', label: 'None', pt: 0, mm: '0 mm', desc: 'No margin trim' },
  { id: 'light', label: 'Light', pt: 18, mm: '6.3 mm', desc: 'Punch holes & edge dust' },
  { id: 'standard', label: 'Standard', pt: 36, mm: '12.7 mm', desc: 'Normal 0.5" document margins' },
  { id: 'wide', label: 'Wide', pt: 54, mm: '19.0 mm', desc: 'Generous 0.75" trim' },
  { id: 'deep', label: 'Deep', pt: 72, mm: '25.4 mm', desc: 'Deep 1.0" header/border cut' },
];

export const CropPreviewControls: React.FC<CropPreviewControlsProps> = ({
  file,
  margins,
  onChange,
  onlyPreview = false,
  onlyControls = false,
}) => {
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  const [isRendering, setIsRendering] = useState(false);
  const [pageSize, setPageSize] = useState<{ width: number; height: number }>({ width: 595, height: 842 }); // Default A4 in points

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

      // Measure natural dimensions
      const img = new Image();
      img.src = blobUrl;
      img.onload = () => {
        if (img.naturalWidth && img.naturalHeight) {
          // Normalize to typical PDF point scale for margin proportionality
          const aspect = img.naturalWidth / img.naturalHeight;
          if (aspect >= 1) {
            setPageSize({ width: 842, height: Math.round(842 / aspect) });
          } else {
            setPageSize({ width: 595, height: Math.round(595 / aspect) });
          }
        }
      };
    } else {
      // PDF file: create fallback blob url and render crisp page 1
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
          // Keep blob URL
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

  const keptWidth = Math.max(20, pageSize.width - effLeft - effRight);
  const keptHeight = Math.max(20, pageSize.height - effTop - effBottom);
  const keptPct = Math.max(5, Math.min(100, Math.round((keptWidth * keptHeight) / (pageSize.width * pageSize.height) * 100)));

  const handleGlobalMarginChange = (val: number) => {
    const clamped = Math.max(0, Math.min(120, val));
    onChange((prev) => ({
      ...prev,
      globalMargin: clamped,
      top: clamped,
      bottom: clamped,
      left: clamped,
      right: clamped,
    }));
  };

  const handleEdgeChange = (edge: 'top' | 'bottom' | 'left' | 'right', val: number) => {
    const clamped = Math.max(0, Math.min(120, val));
    onChange((prev) => ({
      ...prev,
      [edge]: clamped,
    }));
  };

  const toggleUniform = () => {
    onChange((prev) => {
      const nextUniform = !prev.uniform;
      if (nextUniform) {
        return {
          ...prev,
          uniform: true,
          top: prev.globalMargin,
          bottom: prev.globalMargin,
          left: prev.globalMargin,
          right: prev.globalMargin,
        };
      }
      return {
        ...prev,
        uniform: false,
      };
    });
  };

  const applyPreset = (pt: number) => {
    onChange({
      uniform: true,
      globalMargin: pt,
      top: pt,
      bottom: pt,
      left: pt,
      right: pt,
    });
  };

  const resetMargins = () => {
    applyPreset(36);
  };

  const isCurrentPreset = (pt: number) => {
    return margins.uniform && margins.globalMargin === pt;
  };

  const isPhoto = file ? !(file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) : false;

  const previewElement = (
    <div className="bg-slate-900/90 border border-slate-800/90 rounded-2xl p-4 sm:p-6 shadow-xl relative overflow-hidden backdrop-blur-sm h-full flex flex-col" data-testid="crop-preview-studio">
      {/* Studio Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-indigo-600/20 text-indigo-400 border border-indigo-500/30">
              <Crop className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-sm font-semibold text-white flex items-center gap-2">
                Live Crop & Margin Studio
                {file && (
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium border ${
                    isPhoto
                      ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                      : 'bg-blue-500/10 text-blue-300 border-blue-500/30'
                  }`}>
                    {isPhoto ? 'Photo / Image' : 'PDF Document'}
                  </span>
                )}
              </h4>
              <p className="text-xs text-slate-400">
                {file
                  ? file.name
                  : 'Upload a PDF or Photo above to preview & adjust crop margins live'}
              </p>
            </div>
          </div>

          {file && (
            <div className="flex items-center gap-2">
              <span className="text-xs px-2.5 py-1 rounded-full font-mono bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 flex items-center gap-1.5 shadow-sm">
                <Sparkles className="w-3 h-3 text-indigo-400 animate-pulse" />
                Retained Content: {keptPct}%
              </span>
              <button
                type="button"
                onClick={resetMargins}
                title="Reset to standard 36 pt margin"
                className="p-1.5 text-xs text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700 transition-colors flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Reset</span>
              </button>
            </div>
          )}
        </div>

        {/* Viewport Frame */}
        <div className="min-h-[360px] sm:min-h-[420px] bg-slate-950/90 rounded-xl border border-slate-800/80 p-4 relative flex items-center justify-center overflow-hidden">
          {/* Subtle Blueprint Grid Pattern */}
          <div
            className="absolute inset-0 opacity-[0.07] pointer-events-none"
            style={{
              backgroundImage: 'radial-gradient(#6366f1 1px, transparent 1px)',
              backgroundSize: '20px 20px',
            }}
          />

          {isRendering && (
            <div className="absolute inset-0 z-30 bg-slate-950/80 backdrop-blur-sm flex flex-col items-center justify-center gap-2">
              <Loader2 className="w-7 h-7 text-indigo-400 animate-spin" />
              <p className="text-xs text-indigo-300 font-medium">Rendering document preview...</p>
            </div>
          )}

          {!file ? (
            /* Empty State Placeholder */
            <div className="text-center p-8 max-w-md mx-auto space-y-4 z-10">
              <div className="w-16 h-16 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center mx-auto shadow-inner">
                <Crop className="w-8 h-8 opacity-80" />
              </div>
              <div>
                <h5 className="text-base font-semibold text-slate-200">No Document or Photo Uploaded</h5>
                <p className="text-xs text-slate-400 mt-1">
                  Drag and drop or select a PDF document or photo (JPG, PNG, WEBP) above to see live crop boundaries and trimmed outer margins.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                <span className="text-[11px] px-2.5 py-1 rounded-md bg-slate-800 text-slate-300 border border-slate-700">
                  📄 PDF Pages
                </span>
                <span className="text-[11px] px-2.5 py-1 rounded-md bg-slate-800 text-slate-300 border border-slate-700">
                  🖼️ JPG / PNG Photos
                </span>
                <span className="text-[11px] px-2.5 py-1 rounded-md bg-slate-800 text-slate-300 border border-slate-700">
                  ✂️ Margin Trim
                </span>
              </div>
            </div>
          ) : (
            /* Active Document / Photo Preview Frame with Live Margin Overlays */
            <div
              className="relative inline-block max-h-[380px] max-w-full rounded-lg overflow-hidden shadow-2xl border border-slate-700/80 bg-white selection:none"
              style={{
                aspectRatio: `${pageSize.width} / ${pageSize.height}`,
              }}
            >
              {/* Document / Photo Content */}
              {previewSrc ? (
                <img
                  src={previewSrc}
                  alt="Crop Document Preview"
                  className="w-full h-full object-contain block max-h-[380px] select-none pointer-events-none"
                />
              ) : (
                <div className="w-64 h-80 bg-slate-100 flex items-center justify-center text-slate-400 text-xs">
                  Loading preview...
                </div>
              )}

              {/* ── Interactive Shaded Margin Bands Overlay ── */}
              {/* Top Shaded Margin */}
              {topPct > 0 && (
                <div
                  className="absolute left-0 right-0 top-0 bg-slate-950/75 backdrop-blur-[1.5px] border-b-2 border-dashed border-rose-400/90 z-10 transition-all duration-150 flex items-center justify-center"
                  style={{ height: `${topPct}%` }}
                >
                  <span className="text-[10px] font-mono text-rose-300 bg-slate-900/90 px-1.5 py-0.5 rounded shadow border border-rose-500/40">
                    Top: {effTop} pt
                  </span>
                </div>
              )}

              {/* Bottom Shaded Margin */}
              {bottomPct > 0 && (
                <div
                  className="absolute left-0 right-0 bottom-0 bg-slate-950/75 backdrop-blur-[1.5px] border-t-2 border-dashed border-rose-400/90 z-10 transition-all duration-150 flex items-center justify-center"
                  style={{ height: `${bottomPct}%` }}
                >
                  <span className="text-[10px] font-mono text-rose-300 bg-slate-900/90 px-1.5 py-0.5 rounded shadow border border-rose-500/40">
                    Bottom: {effBottom} pt
                  </span>
                </div>
              )}

              {/* Left Shaded Margin */}
              {leftPct > 0 && (
                <div
                  className="absolute left-0 bg-slate-950/75 backdrop-blur-[1.5px] border-r-2 border-dashed border-rose-400/90 z-10 transition-all duration-150 flex items-center justify-center"
                  style={{
                    top: `${topPct}%`,
                    bottom: `${bottomPct}%`,
                    width: `${leftPct}%`,
                  }}
                >
                  <span className="text-[10px] font-mono text-rose-300 bg-slate-900/90 px-1 py-0.5 rounded shadow border border-rose-500/40 transform -rotate-90">
                    {effLeft}pt
                  </span>
                </div>
              )}

              {/* Right Shaded Margin */}
              {rightPct > 0 && (
                <div
                  className="absolute right-0 bg-slate-950/75 backdrop-blur-[1.5px] border-l-2 border-dashed border-rose-400/90 z-10 transition-all duration-150 flex items-center justify-center"
                  style={{
                    top: `${topPct}%`,
                    bottom: `${bottomPct}%`,
                    width: `${rightPct}%`,
                  }}
                >
                  <span className="text-[10px] font-mono text-rose-300 bg-slate-900/90 px-1 py-0.5 rounded shadow border border-rose-500/40 transform rotate-90">
                    {effRight}pt
                  </span>
                </div>
              )}

              {/* ── Retained Content Crop Boundary Box ── */}
              <div
                className="absolute z-20 pointer-events-none transition-all duration-150"
                style={{
                  top: `${topPct}%`,
                  bottom: `${bottomPct}%`,
                  left: `${leftPct}%`,
                  right: `${rightPct}%`,
                }}
              >
                {/* Glowing crop border */}
                <div className="absolute inset-0 border-2 border-dashed border-indigo-400 shadow-[0_0_12px_rgba(99,102,241,0.4)]" />

                {/* Classic L-Shaped Professional Corner Guides */}
                <div className="absolute -top-1 -left-1 w-3.5 h-3.5 border-t-2 border-l-2 border-white shadow" />
                <div className="absolute -top-1 -right-1 w-3.5 h-3.5 border-t-2 border-r-2 border-white shadow" />
                <div className="absolute -bottom-1 -left-1 w-3.5 h-3.5 border-b-2 border-l-2 border-white shadow" />
                <div className="absolute -bottom-1 -right-1 w-3.5 h-3.5 border-b-2 border-r-2 border-white shadow" />

                {/* Center Badge indicator */}
                <div className="absolute inset-0 flex items-center justify-center opacity-0 hover:opacity-100 sm:opacity-90 transition-opacity pointer-events-none">
                  <span className="text-[11px] font-semibold bg-slate-950/80 text-white px-2.5 py-1 rounded-md border border-indigo-500/50 shadow-lg backdrop-blur-sm flex items-center gap-1.5">
                    <Scissors className="w-3 h-3 text-indigo-400" />
                    Cropped Content Area ({keptPct}%)
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
  );

  const controlsElement = (
    <div className="space-y-6">
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-6 shadow-xl backdrop-blur-sm">
        {/* Margin Level Presets Section */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <label className="text-sm font-semibold text-white flex items-center gap-2">
              <Sliders className="w-4 h-4 text-indigo-400" />
              Margin Level Presets
            </label>
            <span className="text-xs text-slate-400 font-mono">
              Current: <strong className="text-indigo-400">{margins.globalMargin} pt</strong>
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {MARGIN_PRESETS.map((preset) => {
              const active = isCurrentPreset(preset.pt);
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.pt)}
                  className={`flex flex-col items-start p-3 rounded-xl border text-left transition-all ${
                    active
                      ? 'bg-indigo-600/20 border-indigo-500 ring-2 ring-indigo-500/30 shadow-lg shadow-indigo-500/10'
                      : 'bg-slate-800/60 border-slate-700/70 hover:bg-slate-800 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span className={`text-xs font-bold ${active ? 'text-indigo-300' : 'text-slate-200'}`}>
                      {preset.label}
                    </span>
                    {active && <Check className="w-3.5 h-3.5 text-indigo-400" />}
                  </div>
                  <span className="text-[11px] font-mono text-indigo-400 font-semibold mt-0.5">
                    {preset.pt} pt
                  </span>
                  <span className="text-[10px] text-slate-400 mt-1 line-clamp-1">
                    {preset.mm}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Mode Switcher: Uniform vs Custom Edges */}
        <div className="pt-2 border-t border-slate-800/80">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h5 className="text-sm font-semibold text-white flex items-center gap-2">
                Crop Margins & Trimming
              </h5>
              <p className="text-xs text-slate-400">
                Adjust points trimmed from outer borders (1 pt = 1/72 in ≈ 0.35 mm)
              </p>
            </div>

            <button
              type="button"
              onClick={toggleUniform}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-2 transition-all ${
                margins.uniform
                  ? 'bg-indigo-600/20 text-indigo-300 border-indigo-500/40 hover:bg-indigo-600/30'
                  : 'bg-amber-600/20 text-amber-300 border-amber-500/40 hover:bg-amber-600/30'
              }`}
            >
              {margins.uniform ? (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  Uniform (All 4 Sides Linked)
                </>
              ) : (
                <>
                  <Unlock className="w-3.5 h-3.5" />
                  Custom Edge Margins (Unlinked)
                </>
              )}
            </button>
          </div>

          {/* Uniform Mode Slider */}
          {margins.uniform ? (
            <div className="space-y-3 bg-slate-950/60 p-4 rounded-xl border border-slate-800">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300 flex items-center gap-2">
                  <span>Uniform Margin Level:</span>
                  <span className="text-slate-400 font-normal">
                    {(margins.globalMargin * 0.3528).toFixed(1)} mm · {(margins.globalMargin / 72).toFixed(2)} inches
                  </span>
                </span>
                <span className="text-indigo-400 font-mono text-sm font-bold bg-indigo-500/10 px-2 py-0.5 rounded border border-indigo-500/20">
                  {margins.globalMargin} pt
                </span>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleGlobalMarginChange(margins.globalMargin - 5)}
                  disabled={margins.globalMargin <= 0}
                  className="px-2 py-1 text-xs bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-300 rounded border border-slate-700 font-mono"
                >
                  -5
                </button>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={margins.globalMargin}
                  onChange={(e) => handleGlobalMarginChange(Number(e.target.value))}
                  className="w-full accent-indigo-500 h-2 bg-slate-800 rounded-lg cursor-pointer"
                  data-testid="crop-margin-slider"
                />
                <button
                  type="button"
                  onClick={() => handleGlobalMarginChange(margins.globalMargin + 5)}
                  disabled={margins.globalMargin >= 100}
                  className="px-2 py-1 text-xs bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-300 rounded border border-slate-700 font-mono"
                >
                  +5
                </button>
              </div>

              <div className="flex justify-between text-[11px] text-slate-400 font-mono pt-1">
                <span>0 pt (No trim)</span>
                <span>36 pt (Standard)</span>
                <span>72 pt (1.0 inch)</span>
                <span>100 pt (Deep)</span>
              </div>
            </div>
          ) : (
            /* Custom Edge Margins Mode (Top, Bottom, Left, Right) */
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 bg-slate-950/60 p-4 rounded-xl border border-slate-800">
              {/* Top Edge */}
              <div className="space-y-1.5 p-3 rounded-lg bg-slate-900 border border-slate-800">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-200 font-medium">Top Margin (Header trim)</span>
                  <span className="text-indigo-400 font-mono font-semibold">{margins.top} pt</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={120}
                  value={margins.top}
                  onChange={(e) => handleEdgeChange('top', Number(e.target.value))}
                  className="w-full accent-indigo-500 h-1.5 bg-slate-800 rounded cursor-pointer"
                />
                <div className="text-[10px] text-slate-400 flex justify-between">
                  <span>{(margins.top * 0.3528).toFixed(1)} mm</span>
                  <span>Trim top header</span>
                </div>
              </div>

              {/* Bottom Edge */}
              <div className="space-y-1.5 p-3 rounded-lg bg-slate-900 border border-slate-800">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-200 font-medium">Bottom Margin (Footer trim)</span>
                  <span className="text-indigo-400 font-mono font-semibold">{margins.bottom} pt</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={120}
                  value={margins.bottom}
                  onChange={(e) => handleEdgeChange('bottom', Number(e.target.value))}
                  className="w-full accent-indigo-500 h-1.5 bg-slate-800 rounded cursor-pointer"
                />
                <div className="text-[10px] text-slate-400 flex justify-between">
                  <span>{(margins.bottom * 0.3528).toFixed(1)} mm</span>
                  <span>Trim page numbers</span>
                </div>
              </div>

              {/* Left Edge */}
              <div className="space-y-1.5 p-3 rounded-lg bg-slate-900 border border-slate-800">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-200 font-medium">Left Margin (Binding trim)</span>
                  <span className="text-indigo-400 font-mono font-semibold">{margins.left} pt</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={120}
                  value={margins.left}
                  onChange={(e) => handleEdgeChange('left', Number(e.target.value))}
                  className="w-full accent-indigo-500 h-1.5 bg-slate-800 rounded cursor-pointer"
                />
                <div className="text-[10px] text-slate-400 flex justify-between">
                  <span>{(margins.left * 0.3528).toFixed(1)} mm</span>
                  <span>Punch holes / binding</span>
                </div>
              </div>

              {/* Right Edge */}
              <div className="space-y-1.5 p-3 rounded-lg bg-slate-900 border border-slate-800">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-200 font-medium">Right Margin (Outer trim)</span>
                  <span className="text-indigo-400 font-mono font-semibold">{margins.right} pt</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={120}
                  value={margins.right}
                  onChange={(e) => handleEdgeChange('right', Number(e.target.value))}
                  className="w-full accent-indigo-500 h-1.5 bg-slate-800 rounded cursor-pointer"
                />
                <div className="text-[10px] text-slate-400 flex justify-between">
                  <span>{(margins.right * 0.3528).toFixed(1)} mm</span>
                  <span>Trim scanner border</span>
                </div>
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
    <div className="space-y-6" data-testid="crop-preview-studio">
      {previewElement}
      {controlsElement}
    </div>
  );
};

export default CropPreviewControls;
