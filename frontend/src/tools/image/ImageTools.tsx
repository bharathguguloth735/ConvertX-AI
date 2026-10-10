/**
 * Image Tools — extracted from FileToolPage.tsx
 */
import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import FileToolPage from '../FileToolPage';
import RotatePreviewControls from '@/components/RotatePreviewControls';

import { ImageCropStudio } from './ImageCropStudio';

// Image Crop Tool
export const ImageCropTool: React.FC = () => {
  return <ImageCropStudio />;
};

// Image Compressor Tool with Target KB Converter
export const ImageCompressorTool: React.FC = () => {
  const [targetSizeInput, setTargetSizeInput] = useState<string>('100');
  const [targetUnit, setTargetUnit] = useState<'KB' | 'MB'>('KB');

  const QUICK_IMAGE_PRESETS = [
    { value: 50, unit: 'KB' as const, label: '50 KB', desc: 'Passport / Photo' },
    { value: 100, unit: 'KB' as const, label: '100 KB', desc: 'ID / Govt Portal' },
    { value: 200, unit: 'KB' as const, label: '200 KB', desc: 'Job / Web Form' },
    { value: 500, unit: 'KB' as const, label: '500 KB', desc: 'HD Social' },
  ];

  const handleUnitToggle = (newUnit: 'KB' | 'MB') => {
    if (newUnit === targetUnit) return;
    const currentVal = parseFloat(targetSizeInput);
    if (newUnit === 'MB') {
      if (!isNaN(currentVal) && currentVal > 0) {
        const inMb = Number((currentVal / 1024).toFixed(2));
        setTargetSizeInput(String(inMb > 0 ? inMb : 0.5));
      } else {
        setTargetSizeInput('1');
      }
    } else {
      if (!isNaN(currentVal) && currentVal > 0) {
        const inKb = Math.round(currentVal * 1024);
        setTargetSizeInput(String(Math.max(10, inKb)));
      } else {
        setTargetSizeInput('100');
      }
    }
    setTargetUnit(newUnit);
  };

  const selectPreset = (value: number, unit: 'KB' | 'MB') => {
    setTargetUnit(unit);
    setTargetSizeInput(String(value));
  };

  const effectiveTargetKb: number = (() => {
    const parsed = parseFloat(targetSizeInput);
    if (isNaN(parsed) || parsed <= 0) return 100;
    if (targetUnit === 'MB') {
      return Math.max(20, Math.round(parsed * 1024));
    }
    return Math.max(10, Math.round(parsed));
  })();

  const effectiveQuality = (() => {
    if (effectiveTargetKb <= 50) return 40;
    if (effectiveTargetKb <= 100) return 60;
    if (effectiveTargetKb <= 200) return 75;
    if (effectiveTargetKb <= 500) return 85;
    return 90;
  })();

  return (
    <FileToolPage
      title="Image Compressor"
      description="Compress image to exact target KB with sharp visual fidelity"
      icon="🖼️"
      acceptedFormats={['jpg', 'jpeg', 'png', 'webp']}
      endpoint="/image/compress"
      previewType="image"
      maxSizeMB={20}
      buildFormData={(file) => {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('quality', String(effectiveQuality));
        fd.append('target_kb', String(effectiveTargetKb));
        return fd;
      }}
      extraFields={
        <div className="space-y-3.5">
          <div className="flex items-center justify-between pb-1 border-b border-slate-100">
            <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              Target Photo Size
            </label>
            <span className="text-[11px] font-mono font-bold text-brand-600 bg-brand-50 px-2 py-0.5 rounded-md border border-brand-200">
              ≤ {effectiveTargetKb >= 1024 ? `${(effectiveTargetKb / 1024).toFixed(1)} MB` : `${effectiveTargetKb} KB`}
            </span>
          </div>

          {/* Quick Presets */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Quick Photo Presets
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {QUICK_IMAGE_PRESETS.map((p) => {
                const isSelected =
                  targetUnit === p.unit && parseFloat(targetSizeInput) === p.value;
                return (
                  <button
                    key={`${p.value}-${p.unit}`}
                    type="button"
                    onClick={() => selectPreset(p.value, p.unit)}
                    className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center ${
                      isSelected
                        ? 'bg-brand-50 border-brand-500 text-brand-700 ring-2 ring-brand-500/20 shadow-2xs'
                        : 'bg-white border-slate-200/90 text-slate-700 hover:border-slate-300 hover:bg-slate-50/60'
                    }`}
                  >
                    <span className="text-sm font-extrabold font-mono leading-tight">{p.label}</span>
                    <span className="text-[10px] text-slate-400 mt-0.5">{p.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Size Section (ALWAYS VISIBLE!) */}
          <div className="p-3.5 rounded-2xl bg-slate-50/90 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">
                Custom Photo Limit
              </span>
              <span className="text-[11px] text-slate-500">
                Type any exact limit
              </span>
            </div>

            {/* Input with KB / MB unit selector */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  id="image-custom-target-input"
                  type="text"
                  inputMode="decimal"
                  value={targetSizeInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (/^\d*\.?\d*$/.test(val)) {
                      setTargetSizeInput(val);
                    }
                  }}
                  onBlur={() => {
                    if (!targetSizeInput || parseFloat(targetSizeInput) <= 0) {
                      setTargetSizeInput(targetUnit === 'MB' ? '1' : '100');
                    }
                  }}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-sm font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 shadow-2xs"
                  placeholder={targetUnit === 'MB' ? 'e.g. 1.0' : 'e.g. 75'}
                />
              </div>

              <div className="flex rounded-xl border border-slate-200 bg-white p-0.5 text-xs font-bold shadow-2xs">
                <button
                  type="button"
                  id="btn-image-unit-kb"
                  onClick={() => handleUnitToggle('KB')}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                    targetUnit === 'KB' ? 'bg-brand-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  KB
                </button>
                <button
                  type="button"
                  id="btn-image-unit-mb"
                  onClick={() => handleUnitToggle('MB')}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                    targetUnit === 'MB' ? 'bg-brand-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  MB
                </button>
              </div>
            </div>

            {/* Quick increment/decrement buttons */}
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="text-[11px] text-slate-500 font-medium mr-1">Adjust:</span>
              {(targetUnit === 'KB' ? [-50, -25, +25, +50] : [-1, -0.5, +0.5, +1]).map((delta) => (
                <button
                  key={delta}
                  type="button"
                  onClick={() => {
                    const curr = parseFloat(targetSizeInput) || (targetUnit === 'MB' ? 1 : 100);
                    if (targetUnit === 'MB') {
                      const updated = Math.max(0.1, Number((curr + delta).toFixed(1)));
                      setTargetSizeInput(String(updated));
                    } else {
                      const updated = Math.max(10, Math.round(curr + delta));
                      setTargetSizeInput(String(updated));
                    }
                  }}
                  className="px-2.5 py-0.5 text-[11px] font-mono font-semibold rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer shadow-2xs"
                >
                  {delta > 0 ? `+${delta}` : delta} {targetUnit}
                </button>
              ))}
            </div>

            {/* Helper text */}
            <p className="text-[11px] text-slate-500 leading-relaxed">
              {targetUnit === 'KB' && parseFloat(targetSizeInput) > 0 && parseFloat(targetSizeInput) < 10 ? (
                <span className="text-amber-600 font-medium">
                  ⚠️ Minimum photo size is 10 KB to preserve facial clarity.
                </span>
              ) : (
                <span>Target maximum photo file size for online portal submissions.</span>
              )}
            </p>
          </div>
        </div>
      }
      resultRenderer={(result: unknown) => {
        const r = result as { original_size?: number; compressed_size?: number; reduction_percent?: number };
        return r.original_size ? (
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 mb-4 text-sm space-y-2">
            <div className="flex justify-between text-slate-600 font-mono text-xs">
              <span>Original: {(r.original_size / 1024).toFixed(0)} KB</span>
              <span>Compressed: {((r.compressed_size ?? 0) / 1024).toFixed(0)} KB</span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-200">
              <span className="text-xs text-slate-500 font-medium">Space Saved</span>
              <span className="text-emerald-600 font-bold text-xs bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                ✓ Reduced by {r.reduction_percent}%
              </span>
            </div>
          </div>
        ) : null;
      }}
    />
  );
};

// Image Converter Tool
export const ImageConverterTool: React.FC = () => {
  const [searchParams] = useSearchParams();
  const formatParam = searchParams.get('to') || searchParams.get('format');
  const [targetFormat, setTargetFormat] = useState(formatParam || 'png');
  const [quality, setQuality] = useState(90);

  useEffect(() => {
    if (formatParam) setTargetFormat(formatParam);
  }, [formatParam]);

  return (
    <FileToolPage
      title="Image Converter"
      description="Convert images between JPG, PNG, WEBP, GIF, BMP, and TIFF formats"
      icon="🔄"
      acceptedFormats={['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'tiff']}
      endpoint="/image/convert"
      previewType="image"
      maxSizeMB={25}
      buildFormData={(file) => {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('target_format', targetFormat);
        fd.append('quality', String(quality));
        return fd;
      }}
      extraFields={
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Target Format</label>
            <select id="image-convert-target-format" className="select w-full font-medium text-slate-900 bg-white border-slate-300" value={targetFormat} onChange={e => setTargetFormat(e.target.value)}>
              <option value="png">PNG (Lossless, Transparency)</option>
              <option value="jpg">JPG / JPEG (Standard Photos)</option>
              <option value="webp">WEBP (Modern Compressed Web Image)</option>
              <option value="bmp">BMP (Bitmap)</option>
              <option value="gif">GIF (Graphic)</option>
            </select>
          </div>
          {(targetFormat === 'jpg' || targetFormat === 'webp') && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">Output Quality</label>
                <span className="text-brand-600 font-mono font-bold text-xs bg-brand-50 border border-brand-200 px-2 py-0.5 rounded-lg">{quality}%</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { q: 65, label: 'Compact', hint: '65% • Small size' },
                  { q: 80, label: 'Standard', hint: '80% • Balanced' },
                  { q: 90, label: 'High', hint: '90% • Crisp photo' },
                  { q: 98, label: 'Maximum', hint: '98% • Near lossless' },
                ].map((preset) => (
                  <button
                    key={preset.q}
                    type="button"
                    onClick={() => setQuality(preset.q)}
                    className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                      quality === preset.q
                        ? 'bg-brand-50 border-brand-500 text-brand-800 ring-2 ring-brand-500/20 shadow-2xs'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-xs font-bold">{preset.label}</div>
                    <div className="text-[10px] text-slate-400">{preset.hint}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      }
    />
  );
};

// Image Resize Tool
export const ImageResizeTool: React.FC = () => {
  const [width, setWidth] = useState(800);
  const [height, setHeight] = useState(600);
  const [keepAspect, setKeepAspect] = useState(true);
  return (
    <FileToolPage
      title="Image Resizer"
      description="Resize images to any custom dimensions"
      icon="📐"
      acceptedFormats={['jpg', 'jpeg', 'png', 'webp', 'bmp']}
      endpoint="/image/resize"
      previewType="image"
      maxSizeMB={25}
      buildFormData={(file) => {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('width', String(width));
        fd.append('height', String(height));
        fd.append('keep_aspect', String(keepAspect));
        return fd;
      }}
      extraFields={
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Width (px)</label>
              <input id="resize-width" type="number" className="input w-full font-medium text-slate-900 bg-white" value={width}
                onChange={e => setWidth(Math.max(10, Number(e.target.value)))} min={10} />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Height (px)</label>
              <input id="resize-height" type="number" className="input w-full font-medium text-slate-900 bg-white" value={height}
                onChange={e => setHeight(Math.max(10, Number(e.target.value)))} min={10} />
            </div>
          </div>
          <label className="flex items-center gap-2 cursor-pointer text-sm font-medium text-slate-700">
            <input type="checkbox" checked={keepAspect} onChange={e => setKeepAspect(e.target.checked)} className="checkbox" />
            <span>Maintain original aspect ratio</span>
          </label>
        </div>
      }
    />
  );
};

// Image Rotate Tool
export const ImageRotateTool: React.FC = () => {
  const [angle, setAngle] = useState(90);
  return (
    <FileToolPage
      title="Image Rotator"
      description="Rotate photos and images left, right, or upside down with live preview"
      icon="↩️"
      acceptedFormats={['jpg', 'jpeg', 'png', 'webp', 'bmp']}
      endpoint="/image/rotate"
      maxSizeMB={25}
      processButtonText="Rotate Image"
      buildFormData={(file) => {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('angle', String(angle));
        return fd;
      }}
      canvasContent={({ file }) => (
        <RotatePreviewControls
          file={file}
          angle={angle}
          setAngle={setAngle}
          isPdf={false}
          onlyPreview
        />
      )}
      extraFields={
        <RotatePreviewControls
          file={null}
          angle={angle}
          setAngle={setAngle}
          isPdf={false}
          onlyControls
        />
      }
    />
  );
};
