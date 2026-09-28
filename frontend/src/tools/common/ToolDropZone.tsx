// DocuFlow AI — Reusable Tool Dropzone Component
import React from 'react';
import { Upload } from 'lucide-react';

export interface ToolDropZoneProps {
  title: string;
  description: string;
  icon: string;
  acceptedFormats: string[];
  maxSizeMB: number;
  getRootProps: () => Record<string, any>;
  getInputProps: () => Record<string, any>;
  isDragActive: boolean;
  extraFieldsNode?: React.ReactNode;
}

export const ToolDropZone: React.FC<ToolDropZoneProps> = ({
  title,
  description,
  icon,
  acceptedFormats,
  maxSizeMB,
  getRootProps,
  getInputProps,
  isDragActive,
  extraFieldsNode,
}) => {
  return (
    <div className="max-w-3xl mx-auto space-y-8 text-center pt-2">
      {/* Centered Tool Hero */}
      <div className="space-y-3">
        <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-brand-50 to-indigo-50 border border-brand-200/80 flex items-center justify-center text-3xl mx-auto shadow-md">
          {icon}
        </div>
        <h1 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
          {title}
        </h1>
        <p className="text-slate-600 text-sm sm:text-base max-w-xl mx-auto font-medium">
          {description}
        </p>
      </div>

      {/* Centered Large Dropzone */}
      <div
        {...getRootProps()}
        className={`relative rounded-2xl sm:rounded-3xl border-2 border-dashed p-6 sm:p-10 md:p-14 text-center cursor-pointer transition-all duration-300 min-h-[280px] sm:min-h-[360px] flex flex-col items-center justify-center overflow-hidden bg-white shadow-xl ${
          isDragActive
            ? 'border-brand-500 bg-brand-50/40 shadow-brand-500/20 scale-[1.01]'
            : 'border-slate-300 hover:border-brand-500 hover:bg-slate-50/50'
        }`}
        id="file-drop-zone"
      >
        <input {...getInputProps()} id="main-file-input" />

        {/* Geometric Grid Background */}
        <div
          className="absolute inset-0 opacity-20 pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(circle at 1px 1px, #6366f1 1px, transparent 0)',
            backgroundSize: '24px 24px',
          }}
        />

        {/* Upload Icon */}
        <div className="relative mb-5">
          <div
            className={`w-20 h-20 rounded-3xl mx-auto flex items-center justify-center transition-all duration-300 shadow-md ${
              isDragActive
                ? 'bg-brand-600 text-white scale-110 shadow-brand-500/30'
                : 'bg-gradient-to-br from-brand-50 via-indigo-50 to-white text-brand-600 border border-brand-200'
            }`}
          >
            <Upload className="w-10 h-10" />
          </div>
          <div className="absolute -bottom-2 -right-2 bg-indigo-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow">
            CONVERTX
          </div>
        </div>

        <h2 className="text-xl sm:text-2xl font-black text-slate-900 mb-2 tracking-tight">
          {isDragActive ? 'Release to Load Document!' : 'Drag & Drop File Here'}
        </h2>
        <p className="text-slate-500 text-sm font-medium max-w-md mb-6">
          or click anywhere on this canvas to browse files from your computer or device
        </p>

        {/* Primary Browse Button */}
        <button
          type="button"
          className="btn-primary py-3 px-8 text-sm font-bold rounded-2xl shadow-md shadow-brand-500/20 mb-6 cursor-pointer pointer-events-none"
        >
          <Upload className="w-4 h-4 mr-2" />
          <span>Browse From Computer</span>
        </button>

        {/* Formats & Limit Footer */}
        <div className="flex flex-wrap items-center justify-center gap-1.5 max-w-lg">
          {acceptedFormats.map((f) => (
            <span
              key={f}
              className="text-[11px] px-2.5 py-0.5 bg-slate-100 border border-slate-200 rounded-md font-mono text-slate-700 font-semibold uppercase shadow-2xs"
            >
              {f}
            </span>
          ))}
          <span className="text-xs text-slate-400 font-mono ml-2">Max {maxSizeMB}MB</span>
        </div>

        <div className="mt-4 text-[11px] text-slate-400 font-medium">
          💡 Tip: You can also paste copied files directly with <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600 font-mono font-bold">Ctrl+V</kbd>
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
