/**
 * Image Tools — extracted from FileToolPage.tsx
 */
import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import FileToolPage from '../FileToolPage';
import RotatePreviewControls from '@/components/RotatePreviewControls';

// Image Crop Tool
export const ImageCropTool: React.FC = () => {
  const [crop, setCrop] = useState({ x: 0, y: 0, width: 800, height: 600 });
  return (
    <FileToolPage
      title="Image Cropper"
      description="Crop images to any size or aspect ratio"
      icon="✂️"
      acceptedFormats={['jpg', 'jpeg', 'png', 'webp']}
      endpoint="/image/crop"
      previewType="image"
      maxSizeMB={20}
      buildFormData={(file) => {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('x', String(crop.x));
        fd.append('y', String(crop.y));
        fd.append('width', String(crop.width));
        fd.append('height', String(crop.height));
        return fd;
      }}
      extraFields={
        <div className="grid grid-cols-2 gap-3">
          {[
            { label: 'X (Left)', key: 'x' },
            { label: 'Y (Top)', key: 'y' },
            { label: 'Width', key: 'width' },
            { label: 'Height', key: 'height' },
          ].map(({ label, key }) => (
            <div key={key}>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">{label}</label>
              <input
                id={`crop-${key}`}
                type="number"
                className="input py-1.5 text-sm font-medium text-slate-900 bg-white"
                value={crop[key as keyof typeof crop]}
                onChange={e => setCrop(c => ({ ...c, [key]: Number(e.target.value) }))}
                min={0}
              />
            </div>
          ))}
        </div>
      }
    />
  );
};

// Image Compressor Tool
export const ImageCompressorTool: React.FC = () => {
  const [quality, setQuality] = useState(70);
  return (
    <FileToolPage
      title="Image Compressor"
      description="Reduce image file size while maintaining quality"
      icon="🖼️"
      acceptedFormats={['jpg', 'jpeg', 'png', 'webp']}
      endpoint="/image/compress"
      previewType="image"
      maxSizeMB={20}
      buildFormData={(file) => {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('quality', String(quality));
        return fd;
      }}
      extraFields={
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">Compression Quality</label>
            <span className="text-brand-600 font-mono font-bold text-xs bg-brand-50 border border-brand-200 px-2 py-0.5 rounded-lg">{quality}%</span>
          </div>
          <input
            id="image-quality-slider"
            type="range"
            min={10}
            max={100}
            value={quality}
            onChange={e => setQuality(Number(e.target.value))}
            className="w-full accent-brand-500"
          />
          <div className="flex justify-between text-xs text-slate-500 font-medium">
            <span>Smaller file</span>
            <span>Better quality</span>
          </div>
        </div>
      }
      resultRenderer={(result: unknown) => {
        const r = result as { original_size?: number; compressed_size?: number; reduction_percent?: number };
        return r.original_size ? (
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 mb-4 text-sm">
            <div className="flex justify-between text-slate-500">
              <span>Original: {(r.original_size / 1024 / 1024).toFixed(2)} MB</span>
              <span>Compressed: {((r.compressed_size ?? 0) / 1024 / 1024).toFixed(2)} MB</span>
            </div>
            <div className="text-emerald-600 font-bold mt-1">✓ Reduced by {r.reduction_percent}%</div>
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
              <input
                id="image-convert-quality-slider"
                type="range"
                min={20}
                max={100}
                value={quality}
                onChange={e => setQuality(Number(e.target.value))}
                className="w-full accent-brand-500"
              />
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
