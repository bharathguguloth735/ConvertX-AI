import React, { useState, useEffect } from 'react';
import {
  RotateCw,
  RotateCcw,
  ArrowUpDown,
  RefreshCw,
  FileText,
  Image as ImageIcon,
  Loader2,
  Compass,
} from 'lucide-react';
import apiClient from '@/api/client';

interface RotatePreviewControlsProps {
  file: File | null;
  angle: number;
  setAngle: (deg: number | ((prev: number) => number)) => void;
  isPdf?: boolean;
  onlyPreview?: boolean;
  onlyControls?: boolean;
}

export const RotatePreviewControls: React.FC<RotatePreviewControlsProps> = ({
  file,
  angle,
  setAngle,
  isPdf = false,
  onlyPreview = false,
  onlyControls = false,
}) => {
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  const [isRendering, setIsRendering] = useState(false);

  useEffect(() => {
    if (!file) {
      setPreviewSrc(null);
      return;
    }

    const isPdfFile =
      isPdf ||
      file.type === 'application/pdf' ||
      file.name.toLowerCase().endsWith('.pdf');

    let blobUrl: string | null = null;

    if (!isPdfFile) {
      // Standard image preview
      blobUrl = URL.createObjectURL(file);
      setPreviewSrc(blobUrl);
      setIsRendering(false);
    } else {
      // PDF file: create instant fallback blob url
      blobUrl = URL.createObjectURL(file);
      setPreviewSrc(blobUrl);
      setIsRendering(true);

      // Fetch high-resolution page 1 render for smooth, crisp canvas preview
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
          // Keep existing blobUrl as fallback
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
  }, [file, isPdf]);

  const getOrientationLabel = (deg: number) => {
    const normalized = ((deg % 360) + 360) % 360;
    if (normalized === 90) return { label: 'Rotate Right (90° CW)', badge: 'bg-blue-600/20 text-blue-400 border-blue-500/40' };
    if (normalized === 180) return { label: 'Up & Down (180° Flip)', badge: 'bg-amber-600/20 text-amber-400 border-amber-500/40' };
    if (normalized === 270) return { label: 'Rotate Left (90° CCW)', badge: 'bg-indigo-600/20 text-indigo-400 border-indigo-500/40' };
    return { label: 'Original Upright (0°)', badge: 'bg-emerald-600/20 text-emerald-400 border-emerald-500/40' };
  };

  const currentInfo = getOrientationLabel(angle);

  const directionOptions = [
    {
      label: 'Rotate Left',
      subtext: '90° Left',
      deg: 270,
      icon: RotateCcw,
      activeClass: 'bg-indigo-600 text-white border-indigo-600 ring-2 ring-indigo-500/20 shadow-md',
      inactiveClass: 'bg-white text-slate-800 border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/40 hover:text-indigo-900 shadow-2xs',
      iconContainerActive: 'bg-white/20 text-white',
      iconContainerInactive: 'bg-indigo-50 text-indigo-600 border border-indigo-100',
    },
    {
      label: 'Rotate Right',
      subtext: '90° Right',
      deg: 90,
      icon: RotateCw,
      activeClass: 'bg-brand-600 text-white border-brand-600 ring-2 ring-brand-500/20 shadow-md',
      inactiveClass: 'bg-white text-slate-800 border-slate-200 hover:border-brand-300 hover:bg-brand-50/40 hover:text-brand-900 shadow-2xs',
      iconContainerActive: 'bg-white/20 text-white',
      iconContainerInactive: 'bg-blue-50 text-brand-600 border border-brand-100',
    },
    {
      label: 'Up & Down',
      subtext: '180° Flip',
      deg: 180,
      icon: ArrowUpDown,
      activeClass: 'bg-amber-600 text-white border-amber-600 ring-2 ring-amber-500/20 shadow-md',
      inactiveClass: 'bg-white text-slate-800 border-slate-200 hover:border-amber-300 hover:bg-amber-50/40 hover:text-amber-900 shadow-2xs',
      iconContainerActive: 'bg-white/20 text-white',
      iconContainerInactive: 'bg-amber-50 text-amber-600 border border-amber-100',
    },
    {
      label: 'Original',
      subtext: '0° Normal',
      deg: 0,
      icon: RefreshCw,
      activeClass: 'bg-emerald-600 text-white border-emerald-600 ring-2 ring-emerald-500/20 shadow-md',
      inactiveClass: 'bg-white text-slate-800 border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40 hover:text-emerald-900 shadow-2xs',
      iconContainerActive: 'bg-white/20 text-white',
      iconContainerInactive: 'bg-emerald-50 text-emerald-600 border border-emerald-100',
    },
  ];

  const previewElement = (
    <div className="rounded-2xl border border-slate-700/80 bg-slate-900/90 shadow-2xl p-4 overflow-hidden h-full flex flex-col">
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-800">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-blue-500/10 border border-blue-500/30 flex items-center justify-center text-blue-400">
            <Compass className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-white tracking-wide">Live Visual Preview</h4>
            <p className="text-xs text-slate-400 truncate max-w-[200px] sm:max-w-xs">
              {file ? file.name : 'Upload file to preview'}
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
          <span
            className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${currentInfo.badge} flex items-center gap-1.5 shadow-xs`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
            {currentInfo.label}
          </span>
        </div>
      </div>

      {/* Rotatable Preview Viewport */}
      <div className="relative w-full flex-1 min-h-[340px] sm:min-h-[420px] rounded-xl bg-slate-950/90 border border-slate-800/90 flex items-center justify-center overflow-hidden p-6 select-none">
        {/* Subtle Grid Backdrop */}
        <div
          className="absolute inset-0 opacity-15 pointer-events-none"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, #60a5fa 1px, transparent 0)',
            backgroundSize: '20px 20px',
          }}
        />

        {file && previewSrc ? (
          <div className="relative w-full h-full flex items-center justify-center">
            {/* Rotating Container */}
            <div
              className="max-w-[85%] max-h-[85%] flex items-center justify-center transition-transform duration-400 ease-out will-change-transform shadow-2xl relative"
              style={{
                transform: `rotate(${angle}deg)`,
              }}
            >
              {/* Visual Top Edge Indicator to easily trace document orientation */}
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 z-20 bg-blue-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow-md pointer-events-none tracking-wider">
                TOP
              </div>

              {previewSrc.startsWith('data:image') || !isPdf ? (
                <img
                  src={previewSrc}
                  alt="Preview"
                  className="max-h-72 sm:max-h-96 max-w-full object-contain rounded-lg shadow-2xl border border-white/20 bg-white"
                />
              ) : (
                <iframe
                  src={`${previewSrc}#toolbar=0&navpanes=0&scrollbar=0&view=Fit`}
                  title="PDF Document Preview"
                  className="w-64 h-72 sm:w-80 sm:h-96 rounded-lg border border-white/20 bg-white pointer-events-none shadow-2xl"
                />
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center text-center p-6 space-y-2 text-slate-500">
            <div className="w-12 h-12 rounded-2xl bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-400">
              {isPdf ? <FileText className="w-6 h-6" /> : <ImageIcon className="w-6 h-6" />}
            </div>
            <p className="text-sm font-medium text-slate-300">No document uploaded yet</p>
            <p className="text-xs text-slate-500 max-w-xs">
              Upload your file to see it appear and rotate in real time.
            </p>
          </div>
        )}
      </div>

      {/* Quick Stepper Bar */}
      <div className="mt-3 flex items-center justify-between text-xs text-slate-400 px-1">
        <span>Click below or step by 90°:</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAngle((prev) => (prev - 90 + 360) % 360)}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium transition-colors flex items-center gap-1 border border-slate-700 cursor-pointer"
            title="Rotate 90 degrees counter-clockwise"
          >
            <RotateCcw className="w-3 h-3" />
            -90°
          </button>
          <button
            type="button"
            onClick={() => setAngle((prev) => (prev + 90) % 360)}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium transition-colors flex items-center gap-1 border border-slate-700 cursor-pointer"
            title="Rotate 90 degrees clockwise"
          >
            <RotateCw className="w-3 h-3" />
            +90°
          </button>
        </div>
      </div>
    </div>
  );

  const controlsElement = (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <label className="block text-sm font-bold text-slate-900">
          Select Rotation Orientation
        </label>
        <span className="text-xs font-mono font-bold text-brand-600 bg-brand-50 border border-brand-200 px-2 py-0.5 rounded-full">
          {angle % 360}°
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        {directionOptions.map((opt) => {
          const Icon = opt.icon;
          const isSelected = (angle % 360 + 360) % 360 === opt.deg;
          return (
            <button
              key={opt.label}
              type="button"
              onClick={() => setAngle(opt.deg)}
              className={`flex flex-col items-center justify-center p-3 sm:p-3.5 rounded-2xl border text-center transition-all duration-200 cursor-pointer ${
                isSelected ? opt.activeClass : opt.inactiveClass
              }`}
            >
              <div className={`p-2 rounded-xl mb-1.5 transition-colors ${isSelected ? opt.iconContainerActive : opt.iconContainerInactive}`}>
                <Icon className="w-5 h-5" />
              </div>
              <span className={`text-xs sm:text-sm font-bold tracking-tight ${isSelected ? 'text-white' : 'text-slate-900'}`}>
                {opt.label}
              </span>
              <span
                className={`text-[10px] font-medium mt-0.5 ${
                  isSelected ? 'text-white/80' : 'text-slate-500'
                }`}
              >
                {opt.subtext}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );

  if (onlyPreview) return previewElement;
  if (onlyControls) return controlsElement;

  return (
    <div className="space-y-4">
      {previewElement}
      {controlsElement}
    </div>
  );
};

export default RotatePreviewControls;
