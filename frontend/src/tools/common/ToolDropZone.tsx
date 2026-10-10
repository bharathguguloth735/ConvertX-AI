// DocuFlow AI — Reusable Tool Dropzone Component
import React from 'react';
import {
  Upload,
  Lock,
  ShieldCheck,
  Sparkles,
  Zap,
  CheckCircle2,
  Check,
  RefreshCw,
  X,
  Loader2,
  FileText,
  FileCode,
  FileAudio,
  Image as ImageIcon,
  File,
} from 'lucide-react';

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

  // Rich left-side file inspection & processing state props
  selectedFile?: File | { name: string; size?: number; type?: string } | null;
  uploadedFileName?: string | null;
  uploadedFileSize?: number | string | null;
  uploadedFileType?: string | null;
  isUploading?: boolean;
  uploadProgress?: number;
  uploadStatusText?: string;
  onClearFile?: () => void;
  onReplaceFile?: () => void;
  filePreviewUrl?: string | null;
}

function formatFileSize(bytes?: number | string | null): string {
  if (!bytes) return '';
  const num = typeof bytes === 'string' ? parseFloat(bytes) : bytes;
  if (isNaN(num) || num <= 0) return '';
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

function getFileExtension(name?: string | null): string {
  if (!name) return '';
  const parts = name.split('.');
  return parts.length > 1 ? parts.pop()!.toLowerCase() : '';
}

function getFileFormatInfo(name?: string | null, type?: string | null) {
  const ext = getFileExtension(name);
  if (ext === 'pdf') {
    return {
      label: 'PDF Document',
      badgeColor: 'bg-rose-50 text-rose-700 border-rose-200',
      iconBg: 'bg-gradient-to-br from-rose-50 to-red-100/80 text-rose-600 border-rose-200/80',
      Icon: FileText,
    };
  }
  if (['doc', 'docx'].includes(ext)) {
    return {
      label: 'Word Document',
      badgeColor: 'bg-blue-50 text-blue-700 border-blue-200',
      iconBg: 'bg-gradient-to-br from-blue-50 to-indigo-100/80 text-blue-600 border-blue-200/80',
      Icon: FileText,
    };
  }
  if (['txt', 'md', 'rtf', 'csv', 'json'].includes(ext)) {
    return {
      label: 'Text Document',
      badgeColor: 'bg-slate-100 text-slate-700 border-slate-200',
      iconBg: 'bg-gradient-to-br from-slate-50 to-slate-100 text-slate-700 border-slate-200/80',
      Icon: FileCode,
    };
  }
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(ext) || type?.startsWith('image/')) {
    return {
      label: 'Image Asset',
      badgeColor: 'bg-purple-50 text-purple-700 border-purple-200',
      iconBg: 'bg-gradient-to-br from-purple-50 to-violet-100/80 text-purple-600 border-purple-200/80',
      Icon: ImageIcon,
    };
  }
  if (
    ['mp3', 'wav', 'ogg', 'flac', 'm4a', 'aac', 'mp4', 'mov', 'webm'].includes(ext) ||
    type?.startsWith('audio/') ||
    type?.startsWith('video/')
  ) {
    return {
      label: 'Media File',
      badgeColor: 'bg-amber-50 text-amber-700 border-amber-200',
      iconBg: 'bg-gradient-to-br from-amber-50 to-yellow-100/80 text-amber-600 border-amber-200/80',
      Icon: FileAudio,
    };
  }
  return {
    label: ext ? `${ext.toUpperCase()} File` : 'Document',
    badgeColor: 'bg-brand-50 text-brand-700 border-brand-200',
    iconBg: 'bg-gradient-to-br from-brand-50 to-indigo-50 text-brand-600 border-brand-200/80',
    Icon: File,
  };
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
  selectedFile,
  uploadedFileName,
  uploadedFileSize,
  uploadedFileType,
  isUploading,
  uploadProgress,
  uploadStatusText,
  onClearFile,
  onReplaceFile,
  filePreviewUrl,
}) => {
  const hasFile = Boolean(selectedFile || uploadedFileName || isUploading);
  const activeFileName = selectedFile?.name || uploadedFileName || 'Selected Document';
  const activeFileSize = formatFileSize(selectedFile?.size || uploadedFileSize);
  const formatInfo = getFileFormatInfo(activeFileName, selectedFile?.type || uploadedFileType);
  const FormatIcon = formatInfo.Icon;

  return (
    <div className="max-w-7xl mx-auto pt-1 sm:pt-2">
      {/* Mobile-Only Header Hero (Hidden on Laptop/PC where Right Card houses Identity Header) */}
      <div className="lg:hidden text-center space-y-3 mb-6">
        {icon && (
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-brand-50 to-indigo-50 border border-brand-200/80 flex items-center justify-center text-2xl mx-auto shadow-sm">
            {typeof icon === 'string' ? (
              <span className="text-2xl leading-none select-none">{icon}</span>
            ) : (
              icon
            )}
          </div>
        )}
        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
          {title}
        </h1>
        <p className="text-slate-600 text-xs sm:text-sm max-w-xl mx-auto font-medium leading-relaxed">
          {description}
        </p>
      </div>

      {/* Responsive Grid: Vertical Stack on Mobile (< lg), Horizontal 2-Column on Laptop/PC (lg:) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        
        {/* ══════════════════════════════════════════════════════════════════════
            LEFT COLUMN (7 COLS ON LAPTOP/PC):
            STATE A: Empty Dropzone Canvas (When No File is Selected)
            STATE B: Rich Uploaded File Stage (When File is Uploaded or Processing)
        ══════════════════════════════════════════════════════════════════════ */}
        <div className="lg:col-span-7 xl:col-span-7 space-y-4">
          {hasFile ? (
            /* ── STATE B: UPLOADED FILE STUDIO STAGE (SHOWN ON LEFT SIDE) ── */
            <div
              {...getRootProps()}
              className={`group relative rounded-3xl border-2 transition-all duration-300 min-h-[380px] sm:min-h-[440px] flex flex-col justify-between overflow-hidden bg-white shadow-xl hover:shadow-2xl ${
                isDragActive
                  ? 'border-brand-500 bg-brand-50/40 shadow-brand-500/20 scale-[1.01] ring-4 ring-brand-500/10'
                  : 'border-slate-200/90'
              }`}
              id="active-file-stage"
            >
              <input {...getInputProps()} id="main-file-input" />

              {/* Drag Replacement Overlay */}
              {isDragActive && (
                <div className="absolute inset-0 z-40 bg-brand-600/90 backdrop-blur-xs flex flex-col items-center justify-center text-white p-6 text-center animate-fadeIn">
                  <Upload className="w-12 h-12 mb-3 animate-bounce" />
                  <h3 className="text-xl font-black">Release to Replace Document</h3>
                  <p className="text-xs text-white/80 mt-1 max-w-sm truncate">
                    Swapping current file ({activeFileName}) with new document
                  </p>
                </div>
              )}

              {/* Subtle Geometric Canvas Background */}
              <div
                className="absolute inset-0 opacity-25 pointer-events-none"
                style={{
                  backgroundImage: 'radial-gradient(circle at 1px 1px, #cbd5e1 1.2px, transparent 0)',
                  backgroundSize: '24px 24px',
                }}
              />

              {/* 1. File Top Header & Fast Action Bar */}
              <div className="relative z-10 p-4 sm:p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/60">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-11 h-11 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center border shadow-xs flex-shrink-0 ${formatInfo.iconBg}`}
                  >
                    <FormatIcon className="w-5 h-5 sm:w-6 sm:h-6" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3
                        className="text-sm sm:text-base font-black text-slate-900 truncate max-w-[190px] sm:max-w-xs md:max-w-sm"
                        title={activeFileName}
                      >
                        {activeFileName}
                      </h3>
                      <span
                        className={`text-[10px] font-bold font-mono px-2 py-0.5 rounded-md border uppercase shrink-0 ${formatInfo.badgeColor}`}
                      >
                        {formatInfo.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 font-mono mt-0.5">
                      {activeFileSize && <span>{activeFileSize}</span>}
                      {activeFileSize && <span>•</span>}
                      <span className="flex items-center gap-1 text-emerald-600 font-semibold">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Ready</span>
                      </span>
                    </div>
                  </div>
                </div>

                {/* Fast Action Controls */}
                <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => {
                      if (onReplaceFile) {
                        onReplaceFile();
                      } else {
                        const inputEl = document.getElementById('main-file-input') as HTMLInputElement;
                        inputEl?.click();
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 transition-colors shadow-2xs cursor-pointer"
                    title="Choose a different file"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
                    <span>Change File</span>
                  </button>
                  {onClearFile && (
                    <button
                      type="button"
                      onClick={onClearFile}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 transition-colors shadow-2xs cursor-pointer"
                      title="Remove file"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Remove</span>
                    </button>
                  )}
                </div>
              </div>

              {/* 2. Visual Document Stage: Active AI Pipeline or Loaded Preview */}
              <div className="relative z-10 flex-1 p-6 sm:p-8 flex flex-col items-center justify-center text-center">
                {isUploading ? (
                  /* Active AI Processing State */
                  <div className="max-w-md mx-auto space-y-5 animate-fadeIn">
                    <div className="relative w-20 h-20 sm:w-24 sm:h-24 mx-auto flex items-center justify-center">
                      <div className="absolute inset-0 rounded-3xl bg-brand-500/10 animate-ping opacity-30" />
                      <div className="w-18 h-18 sm:w-20 sm:h-20 rounded-3xl bg-gradient-to-br from-brand-600 to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-brand-500/30">
                        <Loader2 className="w-8 h-8 sm:w-9 sm:h-9 animate-spin" />
                      </div>
                      <div className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-emerald-500 text-white flex items-center justify-center ring-4 ring-white shadow-xs">
                        <Sparkles className="w-3.5 h-3.5" />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-brand-50 text-brand-700 border border-brand-200">
                        <span className="relative flex h-2 w-2">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brand-400 opacity-75" />
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-brand-600" />
                        </span>
                        <span>AI Neural Pipeline Processing</span>
                      </div>
                      <h3 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                        {uploadStatusText || 'Analyzing Document with AI...'}
                      </h3>
                      <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                        Processing semantic context, tokens and content for{' '}
                        <span className="font-semibold text-slate-700">{activeFileName}</span>
                      </p>
                    </div>

                    {/* Progress Bar Animation */}
                    <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden border border-slate-200 max-w-xs mx-auto">
                      <div
                        className="h-full bg-gradient-to-r from-brand-500 via-indigo-500 to-brand-500 w-full animate-pulse transition-all duration-300"
                        style={{
                          width: typeof uploadProgress === 'number' && uploadProgress > 0 ? `${uploadProgress}%` : '100%',
                        }}
                      />
                    </div>
                  </div>
                ) : (
                  /* Loaded & Ready State */
                  <div className="max-w-md mx-auto space-y-5 animate-fadeIn">
                    {filePreviewUrl ? (
                      <div className="relative max-h-56 max-w-full overflow-hidden rounded-2xl border border-slate-200 shadow-md mx-auto">
                        {formatInfo.label === 'PDF Document' || activeFileName.toLowerCase().endsWith('.pdf') ? (
                          <iframe src={filePreviewUrl} title={activeFileName} className="w-full h-56 border-0 bg-white" />
                        ) : (
                          <img src={filePreviewUrl} alt={activeFileName} className="object-contain max-h-56 rounded-xl mx-auto" />
                        )}
                      </div>
                    ) : (
                      <div className="relative w-20 h-20 sm:w-24 sm:h-24 mx-auto flex items-center justify-center">
                        <div
                          className={`w-18 h-18 sm:w-20 sm:h-20 rounded-3xl flex items-center justify-center shadow-md border ${formatInfo.iconBg}`}
                        >
                          <FormatIcon className="w-9 h-9 sm:w-10 sm:h-10" />
                        </div>
                        <div className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-emerald-500 text-white flex items-center justify-center ring-4 ring-white shadow-xs">
                          <Check className="w-4 h-4 stroke-[3]" />
                        </div>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Document Loaded & Ready</span>
                      </div>
                      <h3 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight truncate max-w-xs sm:max-w-sm mx-auto">
                        {activeFileName}
                      </h3>
                      <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                        Document successfully loaded. Configure options on the right console or drop a new file to replace.
                      </p>
                    </div>

                    {/* Specs Cards */}
                    <div className="grid grid-cols-2 gap-2.5 max-w-xs mx-auto text-left">
                      <div className="bg-slate-50/80 border border-slate-200/80 rounded-xl p-2.5">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Format</span>
                        <span className="text-xs font-bold text-slate-800 font-mono">{formatInfo.label}</span>
                      </div>
                      <div className="bg-slate-50/80 border border-slate-200/80 rounded-xl p-2.5">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">File Size</span>
                        <span className="text-xs font-bold text-slate-800 font-mono">{activeFileSize || 'Verified'}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* 3. Footer Strip */}
              <div className="relative z-10 px-4 sm:px-6 py-3 border-t border-slate-100 bg-slate-50/60 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                <span className="flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                  <span>256-Bit SSL Encrypted & Private</span>
                </span>
                <span className="font-mono text-[10px] text-slate-400">
                  Drag new file anywhere to replace
                </span>
              </div>
            </div>
          ) : (
            /* ── STATE A: INITIAL EMPTY DROPZONE CANVAS ── */
            <div
              {...getRootProps()}
              className={`group relative rounded-3xl border-2 border-dashed p-6 sm:p-10 md:p-12 text-center cursor-pointer transition-all duration-300 min-h-[360px] sm:min-h-[440px] flex flex-col items-center justify-center overflow-hidden bg-white shadow-xl hover:shadow-2xl ${
                isDragActive
                  ? 'border-brand-500 bg-brand-50/40 shadow-brand-500/20 scale-[1.01] ring-4 ring-brand-500/10'
                  : 'border-slate-300 hover:border-brand-400 hover:bg-slate-50/40'
              }`}
              id="file-drop-zone"
            >
              <input {...getInputProps()} id="main-file-input" />

              {/* Subtle Geometric Canvas Background */}
              <div
                className="absolute inset-0 opacity-35 pointer-events-none"
                style={{
                  backgroundImage: 'radial-gradient(circle at 1px 1px, #cbd5e1 1.2px, transparent 0)',
                  backgroundSize: '24px 24px',
                }}
              />

              {/* Upload Icon Container */}
              <div className="mb-5 flex justify-center relative z-10">
                <div
                  className={`w-20 h-20 rounded-3xl flex items-center justify-center transition-all duration-300 shadow-sm ${
                    isDragActive
                      ? 'bg-brand-600 text-white scale-110 shadow-lg shadow-brand-500/30 ring-4 ring-brand-500/20'
                      : 'bg-gradient-to-b from-brand-50 to-indigo-50/70 text-brand-600 border border-brand-200/80 group-hover:scale-105 group-hover:border-brand-300'
                  }`}
                >
                  <Upload className="w-10 h-10 transition-transform duration-300 group-hover:-translate-y-1" />
                </div>
              </div>

              <h2 className="text-xl sm:text-2xl font-black text-slate-900 mb-2 tracking-tight relative z-10">
                {isDragActive
                  ? dragActiveHeading || 'Release to Load Document!'
                  : heading || 'Drag & Drop File Here'}
              </h2>
              <p className="text-slate-500 text-xs sm:text-sm font-normal max-w-md mx-auto mb-6 leading-relaxed relative z-10 break-normal hyphens-none">
                {subtitle || 'or click anywhere on this canvas to browse files from your computer or device'}
              </p>

              {/* Primary Browse Button (The ONLY Selection Button on the Page) */}
              <div className="mb-6 relative z-10">
                <button
                  type="button"
                  className="inline-flex items-center justify-center gap-2.5 py-3.5 px-8 text-sm sm:text-base font-bold rounded-xl bg-brand-600 hover:bg-brand-700 text-white shadow-md shadow-brand-500/20 hover:shadow-lg hover:shadow-brand-500/30 transition-all duration-200 cursor-pointer pointer-events-none transform group-hover:scale-[1.02]"
                >
                  <Upload className="w-4 h-4 sm:w-5 sm:h-5" />
                  <span>{buttonText || 'Browse From Computer'}</span>
                </button>
              </div>

              {/* Formats & Limit Footer */}
              <div className="flex flex-wrap items-center justify-center gap-1.5 max-w-lg mx-auto relative z-10">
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

              <div className="mt-4 text-xs text-slate-400 font-medium relative z-10">
                💡 Tip: You can also paste copied files directly with{' '}
                <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600 font-mono font-bold text-[11px]">
                  Ctrl+V
                </kbd>
              </div>
            </div>
          )}
        </div>

        {/* ══════════════════════════════════════════════════════════════════════
            RIGHT COLUMN (5 COLS ON LAPTOP/PC): STUDIO CONSOLE & WORKFLOW GUIDE
            (Contains Tool Header, Features, Steps, and Trust Badges - NO DUPLICATE BUTTON)
        ══════════════════════════════════════════════════════════════════════ */}
        <div className="lg:col-span-5 xl:col-span-5">
          <div className="sticky top-24 rounded-3xl bg-white border border-slate-200/90 shadow-xl p-6 sm:p-7 space-y-5">
            
            {/* 1. Tool Identity Header */}
            <div className="flex items-start gap-3.5 pb-4 border-b border-slate-100">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-brand-50 to-indigo-50 border border-brand-200/80 flex items-center justify-center text-2xl flex-shrink-0 shadow-2xs">
                {typeof icon === 'string' ? (
                  <span className="text-2xl leading-none select-none">{icon}</span>
                ) : (
                  icon || <Sparkles className="w-6 h-6 text-brand-600" />
                )}
              </div>
              <div className="min-w-0">
                <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-tight">
                  {title}
                </h2>
                <p className="text-slate-500 text-xs mt-1 leading-relaxed">
                  {description}
                </p>
              </div>
            </div>

            {/* 2. Content: Either Extra Fields OR Studio Workflow & Capabilities Overview */}
            {extraFieldsNode ? (
              <div className="space-y-4 text-left">
                {extraFieldsNode}
              </div>
            ) : (
              <div className="space-y-4">
                {/* Specifications Box */}
                <div className="rounded-2xl bg-slate-50/80 border border-slate-200/80 p-4 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span>Accepted Formats</span>
                    <span className="text-slate-600 font-mono text-[11px] font-bold">
                      {acceptedFormats.slice(0, 4).join(', ')}
                    </span>
                  </div>
                  {limitText && (
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                      <span>Specifications</span>
                      <span className="text-slate-600 font-mono text-[11px]">{limitText}</span>
                    </div>
                  )}
                  {maxSizeMB && !limitText && (
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                      <span>File Limit</span>
                      <span className="text-slate-600 font-mono text-[11px]">Up to {maxSizeMB}MB</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span>Processing Engine</span>
                    <span className="text-brand-600 font-semibold text-[11px] flex items-center gap-1">
                      <Zap className="w-3 h-3 text-brand-600" />
                      <span>Lossless 64-bit Engine</span>
                    </span>
                  </div>
                </div>

                {/* 3-Step Studio Workflow Pipeline */}
                <div className="space-y-2.5 pt-1">
                  <div className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-brand-600" />
                    <span>Processing Workflow</span>
                  </div>
                  
                  <div className="space-y-2">
                    <div className="flex items-center gap-3 p-2.5 rounded-xl bg-brand-50/70 border border-brand-100 text-xs">
                      <div className="w-6 h-6 rounded-lg bg-brand-600 text-white font-bold flex items-center justify-center text-[11px] shrink-0">
                        1
                      </div>
                      <div className="min-w-0">
                        <span className="font-bold text-slate-900">Upload Document:</span>
                        <span className="text-slate-600 ml-1">Drop file or browse on left canvas</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 text-xs">
                      <div className="w-6 h-6 rounded-lg bg-slate-200 text-slate-700 font-bold flex items-center justify-center text-[11px] shrink-0">
                        2
                      </div>
                      <div className="min-w-0">
                        <span className="font-bold text-slate-800">Auto-Process & Customize:</span>
                        <span className="text-slate-500 ml-1">Lossless optimization</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 text-xs">
                      <div className="w-6 h-6 rounded-lg bg-slate-200 text-slate-700 font-bold flex items-center justify-center text-[11px] shrink-0">
                        3
                      </div>
                      <div className="min-w-0">
                        <span className="font-bold text-slate-800">Instant Download:</span>
                        <span className="text-slate-500 ml-1">Ready immediately with zero wait</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 3. Security Guarantee Footer */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400 font-mono">
              <span className="flex items-center gap-1">
                <Lock className="w-3 h-3 text-slate-400" />
                <span>256-bit SSL</span>
              </span>
              <span className="flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-emerald-500" />
                <span>Zero-Retention</span>
              </span>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
};

export default ToolDropZone;
