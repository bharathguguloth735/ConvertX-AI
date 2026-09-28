import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Grid,
  Maximize2,
  Compass,
  Loader2,
} from 'lucide-react';
import apiClient from '@/api/client';

export interface WatermarkSettings {
  text: string;
  mode: 'continuous' | 'dense' | 'single';
  fontSize: number;
  fontColor: string;
  opacity: number;
  rotation: number;
  hSpacing: number;
  vSpacing: number;
  layer: 'background' | 'foreground';
}

interface WatermarkPreviewControlsProps {
  file: File | null;
  settings: WatermarkSettings;
  onChange: (key: keyof WatermarkSettings, value: any) => void;
  onlyPreview?: boolean;
  onlyControls?: boolean;
}

const PRESET_TEXTS = ['WATERMARK', 'CONFIDENTIAL', 'DRAFT', 'DO NOT COPY', 'SAMPLE'];

const PRESET_COLORS = [
  { label: 'Slate Gray', hex: '#64748b' },
  { label: 'Dark Charcoal', hex: '#1e293b' },
  { label: 'Crimson Red', hex: '#ef4444' },
  { label: 'Royal Blue', hex: '#2563eb' },
  { label: 'Emerald Green', hex: '#16a34a' },
  { label: 'Amber Orange', hex: '#d97706' },
];

export const WatermarkPreviewControls: React.FC<WatermarkPreviewControlsProps> = ({
  file,
  settings,
  onChange,
  onlyPreview = false,
  onlyControls = false,
}) => {
  const [docPreview, setDocPreview] = useState<string | null>(null);
  const [isRendering, setIsRendering] = useState(false);

  useEffect(() => {
    if (!file) {
      setDocPreview(null);
      return;
    }

    let blobUrl: string | null = null;
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

    if (isPdf) {
      blobUrl = URL.createObjectURL(file);
      setDocPreview(blobUrl);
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
            setDocPreview(res.data.pages[0].image_data);
          }
        })
        .catch(() => {
          // Keep blobUrl fallback
        })
        .finally(() => {
          setIsRendering(false);
        });
    } else {
      blobUrl = URL.createObjectURL(file);
      setDocPreview(blobUrl);
      setIsRendering(false);
    }

    return () => {
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
      }
    };
  }, [file]);

  // Compute pattern grid dimensions
  const charCount = Math.max(settings.text.length, 6);
  const textApproxWidth = charCount * (settings.fontSize * 0.58);
  const densityMultiplier = settings.mode === 'dense' ? 0.6 : 1.0;
  const patternW = Math.max(90, (textApproxWidth + settings.hSpacing) * densityMultiplier);
  const patternH = Math.max(50, (settings.fontSize * 2.8 + settings.vSpacing) * densityMultiplier);

  const previewElement = (
    <div className="rounded-2xl border border-slate-700/80 bg-slate-900/90 shadow-2xl p-4 overflow-hidden h-full flex flex-col">
      {/* Header bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-blue-500/10 border border-blue-500/30 flex items-center justify-center text-blue-400">
              <Compass className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white tracking-wide">Live Watermark Preview</h4>
              <p className="text-xs text-slate-400">
                {file ? file.name : 'Sample document preview (Continuous Pattern)'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isRendering && (
              <span className="flex items-center gap-1.5 text-xs text-slate-400 bg-slate-800 px-2 py-1 rounded-md border border-slate-700">
                <Loader2 className="w-3 h-3 animate-spin text-blue-400" />
                Rendering...
              </span>
            )}
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full border bg-blue-600/20 text-blue-400 border-blue-500/40 flex items-center gap-1.5 shadow-xs">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" />
              {settings.mode === 'continuous'
                ? 'Continuous Background Pattern'
                : settings.mode === 'dense'
                ? 'Dense Security Mesh'
                : 'Single Center Stamp'}
            </span>
          </div>
        </div>

        {/* Rotatable & Scalable Preview Viewport */}
        <div className="relative w-full h-[400px] sm:h-[440px] rounded-xl bg-slate-950/90 border border-slate-800 flex items-center justify-center overflow-hidden select-none p-4">
          {/* Subtle Grid Backdrop */}
          <div
            className="absolute inset-0 opacity-15 pointer-events-none"
            style={{
              backgroundImage:
                'radial-gradient(circle at 1px 1px, #60a5fa 1px, transparent 0)',
              backgroundSize: '20px 20px',
            }}
          />

          {/* Document Sheet (Standard Letter / A4 Aspect Ratio) */}
          <div className="relative w-[280px] sm:w-[320px] h-[390px] sm:h-[420px] bg-white rounded-lg shadow-2xl overflow-hidden border border-slate-300/80 flex flex-col justify-between">
            {/* If actual file preview exists, display it as document background */}
            {docPreview ? (
              <div className="absolute inset-0 z-0">
                {docPreview.startsWith('data:image') ? (
                  <img
                    src={docPreview}
                    alt="Document preview"
                    className="w-full h-full object-contain bg-white"
                  />
                ) : (
                  <iframe
                    src={`${docPreview}#toolbar=0&navpanes=0&scrollbar=0&view=Fit`}
                    title="Document Preview"
                    className="w-full h-full border-0 pointer-events-none bg-white"
                  />
                )}
              </div>
            ) : (
              /* Sample Document Representation matching user's reference image */
              <div className="absolute inset-0 p-5 z-0 flex flex-col justify-between select-none bg-white">
                <div className="space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                    <div className="flex items-center gap-1.5">
                      <div className="w-5 h-5 rounded bg-blue-600 flex items-center justify-center text-white text-[10px] font-bold">
                        D
                      </div>
                      <span className="text-[11px] font-bold text-slate-800">DocuFlow AI</span>
                    </div>
                    <span className="bg-blue-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded">
                      PDF
                    </span>
                  </div>

                  <h5 className="text-[13px] font-bold text-slate-900 text-center pt-1">
                    AI Empowering Future Careers
                  </h5>

                  <div className="space-y-2 pt-2">
                    <div className="h-3.5 bg-slate-200 rounded-sm w-full" />
                    <div className="h-3.5 bg-slate-200 rounded-sm w-full" />
                    <div className="h-3.5 bg-slate-200 rounded-sm w-5/6" />
                  </div>

                  <div className="space-y-2 pt-3">
                    <div className="h-3.5 bg-slate-200 rounded-sm w-full" />
                    <div className="h-3.5 bg-slate-200 rounded-sm w-full" />
                    <div className="h-3.5 bg-slate-200 rounded-sm w-4/6" />
                  </div>

                  <div className="space-y-2 pt-3">
                    <div className="h-3.5 bg-slate-200 rounded-sm w-full" />
                    <div className="h-3.5 bg-slate-200 rounded-sm w-full" />
                  </div>
                </div>

                <div className="flex justify-between items-center text-[9px] text-slate-400 pt-2 border-t border-slate-100">
                  <span>Confidential Document</span>
                  <span>Page 1 of 1</span>
                </div>
              </div>
            )}

            {/* ─── LIVE SVG CONTINUOUS WATERMARK OVERLAY ─── */}
            <div
              className={`absolute inset-0 pointer-events-none transition-opacity duration-300 ${
                settings.layer === 'background' ? 'z-10 mix-blend-multiply' : 'z-20'
              }`}
            >
              <svg className="w-full h-full" xmlns="http://www.w3.org/2000/svg">
                <defs>
                  {/* Continuous Pattern Def */}
                  <pattern
                    id="live-watermark-pattern"
                    width={patternW}
                    height={patternH}
                    patternUnits="userSpaceOnUse"
                    patternTransform={`rotate(-${settings.rotation})`}
                  >
                    <text
                      x={patternW / 2}
                      y={patternH / 2}
                      fill={settings.fontColor}
                      fillOpacity={settings.opacity / 100}
                      fontSize={settings.fontSize * 0.75}
                      fontFamily="sans-serif"
                      fontWeight="bold"
                      textAnchor="middle"
                      dominantBaseline="middle"
                      letterSpacing="0.05em"
                    >
                      {settings.text || 'WATERMARK'}
                    </text>
                  </pattern>
                </defs>

                {settings.mode === 'single' ? (
                  /* Single Center Stamp */
                  <g transform={`rotate(-${settings.rotation}, 140, 200)`}>
                    <text
                      x="50%"
                      y="50%"
                      fill={settings.fontColor}
                      fillOpacity={settings.opacity / 100}
                      fontSize={settings.fontSize * 1.3}
                      fontFamily="sans-serif"
                      fontWeight="bold"
                      textAnchor="middle"
                      dominantBaseline="middle"
                      letterSpacing="0.08em"
                    >
                      {settings.text || 'WATERMARK'}
                    </text>
                  </g>
                ) : (
                  /* Continuous Tiled Grid across page */
                  <rect width="100%" height="100%" fill="url(#live-watermark-pattern)" />
                )}
              </svg>
            </div>
          </div>
        </div>

        <p className="mt-2 text-[11px] text-center text-slate-400">
          Showing real-time continuous background watermark. Updates automatically as you adjust options.
        </p>
      </div>
  );

  const controlsElement = (
    <div className="glass-card rounded-2xl p-5 space-y-5 border border-slate-200/80">
        {/* 1. Watermark Text & Quick Presets */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="text-sm font-bold text-slate-900">Watermark Text</label>
            <span className="text-xs text-slate-500 font-mono">
              {settings.text.length} characters
            </span>
          </div>
          <input
            type="text"
            className="input w-full font-semibold text-slate-900"
            value={settings.text}
            onChange={(e) => onChange('text', e.target.value)}
            placeholder="e.g. WATERMARK, CONFIDENTIAL, DRAFT"
            required
          />
          {/* Quick preset tags */}
          <div className="flex flex-wrap gap-1.5 mt-2">
            {PRESET_TEXTS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => onChange('text', tag)}
                className={`text-xs px-2.5 py-1 rounded-lg border font-semibold transition-all cursor-pointer ${
                  settings.text === tag
                    ? 'bg-blue-600 text-white border-blue-500 shadow-xs'
                    : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>
        </div>

        {/* 2. Pattern Style Selection */}
        <div>
          <label className="block text-sm font-bold text-slate-900 mb-2">
            Watermark Pattern Style
          </label>
          <div className="grid grid-cols-3 gap-2">
            {[
              {
                id: 'continuous',
                label: 'Continuous Grid',
                sub: 'Tiled background pattern (Sample style)',
                icon: Grid,
              },
              {
                id: 'dense',
                label: 'Dense Mesh',
                sub: 'Tight security repeating pattern',
                icon: Sparkles,
              },
              {
                id: 'single',
                label: 'Single Center',
                sub: 'Single large diagonal watermark',
                icon: Maximize2,
              },
            ].map((p) => {
              const Icon = p.icon;
              const isSelected = settings.mode === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onChange('mode', p.id)}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                    isSelected
                      ? 'bg-blue-600 text-white border-blue-500 ring-2 ring-blue-400/30 shadow-md'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-blue-300'
                  }`}
                >
                  <div className="flex items-center gap-1.5 mb-1">
                    <Icon className={`w-4 h-4 ${isSelected ? 'text-white' : 'text-blue-600'}`} />
                    <span className="text-xs font-bold">{p.label}</span>
                  </div>
                  <span
                    className={`text-[10px] leading-tight ${
                      isSelected ? 'text-white/80' : 'text-slate-500'
                    }`}
                  >
                    {p.sub}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Slider Settings Grid: Font Size, Opacity, Rotation, Spacing */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200">
          {/* Font Size */}
          <div>
            <div className="flex justify-between items-center text-xs mb-1.5">
              <span className="font-semibold text-slate-800">Font Size</span>
              <span className="font-mono text-blue-600 font-bold">{settings.fontSize} px</span>
            </div>
            <input
              type="range"
              min="18"
              max="54"
              step="2"
              value={settings.fontSize}
              onChange={(e) => onChange('fontSize', Number(e.target.value))}
              className="w-full accent-blue-600 cursor-pointer"
            />
          </div>

          {/* Opacity */}
          <div>
            <div className="flex justify-between items-center text-xs mb-1.5">
              <span className="font-semibold text-slate-800">Opacity / Transparency</span>
              <span className="font-mono text-blue-600 font-bold">{settings.opacity}%</span>
            </div>
            <input
              type="range"
              min="10"
              max="80"
              step="5"
              value={settings.opacity}
              onChange={(e) => onChange('opacity', Number(e.target.value))}
              className="w-full accent-blue-600 cursor-pointer"
            />
          </div>

          {/* Rotation */}
          <div>
            <div className="flex justify-between items-center text-xs mb-1.5">
              <span className="font-semibold text-slate-800">Rotation Angle</span>
              <span className="font-mono text-blue-600 font-bold">{settings.rotation}°</span>
            </div>
            <div className="flex items-center gap-1.5 mb-2">
              {[45, 30, -45, 0].map((deg) => (
                <button
                  key={deg}
                  type="button"
                  onClick={() => onChange('rotation', deg)}
                  className={`text-[11px] px-2 py-1 rounded border font-semibold flex-1 transition-colors cursor-pointer ${
                    settings.rotation === deg
                      ? 'bg-blue-600 text-white border-blue-500'
                      : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                  }`}
                >
                  {deg}°
                </button>
              ))}
            </div>
          </div>

          {/* Spacing (H & V Spacing as shown in reference diagram) */}
          <div>
            <div className="flex justify-between items-center text-xs mb-1.5">
              <span className="font-semibold text-slate-800">Pattern Spacing (H & V)</span>
              <span className="font-mono text-blue-600 font-bold">
                {settings.hSpacing}px × {settings.vSpacing}px
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min="20"
                max="100"
                step="5"
                value={settings.hSpacing}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  onChange('hSpacing', val);
                  onChange('vSpacing', val);
                }}
                className="w-full accent-blue-600 cursor-pointer"
              />
            </div>
          </div>
        </div>

        {/* 4. Color Selection & Layer Placement */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200">
          {/* Color Palette */}
          <div>
            <label className="block text-xs font-semibold text-slate-800 mb-1.5">
              Watermark Color
            </label>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 flex-1">
                {PRESET_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    title={c.label}
                    onClick={() => onChange('fontColor', c.hex)}
                    className={`w-6 h-6 rounded-full border-2 transition-transform cursor-pointer ${
                      settings.fontColor === c.hex
                        ? 'border-blue-600 scale-125 shadow-xs'
                        : 'border-white hover:scale-110 shadow-2xs'
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
              <input
                type="color"
                value={settings.fontColor}
                onChange={(e) => onChange('fontColor', e.target.value)}
                className="w-8 h-8 rounded border border-slate-300 cursor-pointer p-0.5"
                title="Custom color picker"
              />
            </div>
          </div>

          {/* Layer Placement (Background vs Foreground) */}
          <div>
            <label className="block text-xs font-semibold text-slate-800 mb-1.5">
              Layer Placement
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onChange('layer', 'background')}
                className={`py-1.5 px-3 rounded-lg border text-xs font-semibold transition-all cursor-pointer ${
                  settings.layer === 'background'
                    ? 'bg-blue-600 text-white border-blue-500 shadow-xs'
                    : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                }`}
              >
                Background (Behind Text)
              </button>
              <button
                type="button"
                onClick={() => onChange('layer', 'foreground')}
                className={`py-1.5 px-3 rounded-lg border text-xs font-semibold transition-all cursor-pointer ${
                  settings.layer === 'foreground'
                    ? 'bg-blue-600 text-white border-blue-500 shadow-xs'
                    : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                }`}
              >
                Foreground (Over Content)
              </button>
            </div>
          </div>
        </div>
      </div>
  );

  if (onlyPreview) return previewElement;
  if (onlyControls) return controlsElement;

  return (
    <div className="space-y-5">
      {previewElement}
      {controlsElement}
    </div>
  );
};

export default WatermarkPreviewControls;
