// DocuFlow AI — Reusable Tool Dropzone Component
import React from 'react';
import { Upload } from 'lucide-react';

export interface ToolDropZoneProps {
  title: string;
  description: string;
  icon?: string | React.ReactNode;
  heading?: string;
  dragActiveHeading?: string;
  subtitle?: string;
  buttonText?: string;
  acceptedFormats: string[];
  maxSizeMB?: number | string;
  limitText?: string;
  getRootProps: () => Record<string, any>;
  getInputProps: () => Record<string, any>;
  isDragActive: boolean;
  extraFieldsNode?: React.ReactNode;
}

export const ToolDropZone: React.FC<ToolDropZoneProps> = ({
  title,
  description,
  icon,
  heading,
  dragActiveHeading,
  subtitle,
  buttonText,
  acceptedFormats,
  maxSizeMB,
  limitText,
  getRootProps,
  getInputProps,
  isDragActive,
  extraFieldsNode,
}) => {
  return (
    <div className="max-w-3xl mx-auto space-y-8 text-center pt-2">
      {/* Centered Tool Hero */}
      <div className="space-y-3">
        {icon && (
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-brand-50 to-indigo-50 border border-brand-200/80 flex items-center justify-center text-3xl mx-auto shadow-sm">
            {typeof icon === 'string' ? (
              <span className="text-3xl leading-none select-none">{icon}</span>
            ) : (
              icon
            )}
          </div>
        )}
        <h1 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
          {title}
        </h1>
        <p className="text-slate-600 text-sm sm:text-base max-w-xl mx-auto font-medium leading-relaxed break-normal hyphens-none">
          {description}
        </p>
      </div>

      {/* Centered Large Dropzone Canvas */}
      <div
        {...getRootProps()}
        className={`group relative rounded-2xl sm:rounded-3xl border-2 border-dashed p-6 sm:p-10 md:p-14 text-center cursor-pointer transition-all duration-300 min-h-[300px] sm:min-h-[360px] flex flex-col items-center justify-center overflow-hidden bg-white shadow-xl hover:shadow-2xl ${
          isDragActive
            ? 'border-brand-500 bg-brand-50/40 shadow-brand-500/20 scale-[1.01] ring-4 ring-brand-500/10'
            : 'border-slate-300 hover:border-brand-400 hover:bg-slate-50/40'
        }`}
        id="file-drop-zone"
      >
        <input {...getInputProps()} id="main-file-input" />

        {/* Subtle Geometric Canvas Background (Clean, Refined Slate Dots) */}
        <div
          className="absolute inset-0 opacity-35 pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(circle at 1px 1px, #cbd5e1 1.2px, transparent 0)',
            backgroundSize: '24px 24px',
          }}
        />

        {/* Upload Icon Container — Clean, Centered, and Unobstructed */}
        <div className="mb-5 flex justify-center">
          <div
            className={`w-20 h-20 rounded-2xl sm:rounded-3xl flex items-center justify-center transition-all duration-300 shadow-sm ${
              isDragActive
                ? 'bg-brand-600 text-white scale-110 shadow-lg shadow-brand-500/30 ring-4 ring-brand-500/20'
                : 'bg-gradient-to-b from-brand-50 to-indigo-50/70 text-brand-600 border border-brand-200/80 group-hover:scale-105 group-hover:border-brand-300'
            }`}
          >
            <Upload className="w-10 h-10 transition-transform duration-300 group-hover:-translate-y-1" />
          </div>
        </div>

        <h2 className="text-xl sm:text-2xl font-black text-slate-900 mb-2 tracking-tight">
          {isDragActive
            ? dragActiveHeading || 'Release to Load Document!'
            : heading || 'Drag & Drop File Here'}
        </h2>
        <p className="text-slate-500 text-sm sm:text-base font-normal max-w-lg mx-auto mb-6 leading-relaxed break-normal hyphens-none">
          {subtitle || 'or click anywhere on this canvas to browse files from your computer or device'}
        </p>

        {/* Primary Browse Button */}
        <div className="mb-6">
          <button
            type="button"
            className="inline-flex items-center justify-center gap-2.5 py-3.5 px-8 text-sm sm:text-base font-bold rounded-xl bg-brand-600 hover:bg-brand-700 text-white shadow-md shadow-brand-500/20 hover:shadow-lg hover:shadow-brand-500/30 transition-all duration-200 cursor-pointer pointer-events-none transform group-hover:scale-[1.02]"
          >
            <Upload className="w-4 h-4 sm:w-5 sm:h-5" />
            <span>{buttonText || 'Browse From Computer'}</span>
          </button>
        </div>

        {/* Formats & Limit Footer */}
        <div className="flex flex-wrap items-center justify-center gap-1.5 max-w-lg mx-auto">
          {acceptedFormats.map((f) => (
            <span
              key={f}
              className="text-[11px] px-2.5 py-0.5 bg-slate-100 border border-slate-200 rounded-md font-mono text-slate-700 font-semibold uppercase shadow-2xs"
            >
              {f}
            </span>
          ))}
          {limitText ? (
            <span className="text-xs text-slate-400 font-mono ml-2">{limitText}</span>
          ) : maxSizeMB ? (
            <span className="text-xs text-slate-400 font-mono ml-2">Max {maxSizeMB}MB</span>
          ) : null}
        </div>

        <div className="mt-4 text-xs text-slate-400 font-medium">
          💡 Tip: You can also paste copied files directly with{' '}
          <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600 font-mono font-bold text-[11px]">
            Ctrl+V
          </kbd>
        </div>
      </div>

      {/* Optional Pre-Upload Options */}
      {extraFieldsNode && (
        <div className="bg-white border border-slate-200/90 rounded-3xl p-6 shadow-sm text-left">
          {extraFieldsNode}
        </div>
      )}
    </div>
  );
};

export default ToolDropZone;
