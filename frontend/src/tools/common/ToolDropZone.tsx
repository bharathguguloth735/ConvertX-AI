// ConvertXAI — Reusable Tool Dropzone Component
import React from 'react';
import { useTranslation } from 'react-i18next';
import { ToolSpecsCard } from './ToolSpecsCard';
import { ToolWorkflowSteps } from './ToolWorkflowSteps';
import {
  Upload,
  Lock,
  ShieldCheck,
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
  engineName?: string;
  workflowSteps?: Array<{ step: number; title: string; desc: string }>;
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
  engineName,
  workflowSteps,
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
  const { t } = useTranslation();
  const hasFile = Boolean(selectedFile || uploadedFileName || isUploading);
  const activeFileName = selectedFile?.name || uploadedFileName || 'Selected Document';
  const activeFileSize = formatFileSize(selectedFile?.size || uploadedFileSize);
  const formatInfo = getFileFormatInfo(activeFileName, selectedFile?.type || uploadedFileType);
  const FormatIcon = formatInfo.Icon;
  const activeStageRootProps = hasFile ? getRootProps() : undefined;
  const activeStageOrigKeyDown = activeStageRootProps?.onKeyDown as ((e: React.KeyboardEvent) => void) | undefined;

  return (
    <div className="max-w-7xl mx-auto pt-0.5 sm:pt-2">
      {/* Mobile-Only Header Hero (Hidden on Laptop/PC where Right Card houses Identity Header) */}
      <div className="lg:hidden text-center space-y-1 sm:space-y-2.5 mb-2.5 sm:mb-6">
        {icon && (
          <div className="w-10 h-10 sm:w-14 sm:h-14 rounded-xl sm:rounded-2xl bg-gradient-to-br from-brand-50 to-rose-50 dark:from-brand-950/60 dark:to-rose-950/40 border border-brand-200/80 dark:border-brand-800/60 flex items-center justify-center text-xl sm:text-2xl mx-auto shadow-sm">
            {typeof icon === 'string' ? (
              <span className="text-xl sm:text-2xl leading-none select-none">{icon}</span>
            ) : (
              icon
            )}
          </div>
        )}
        <h1 className="text-xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight leading-tight">
          {title}
        </h1>
        <p className="text-slate-600 dark:text-slate-300 text-xs sm:text-sm max-w-xl mx-auto font-medium leading-snug sm:leading-relaxed line-clamp-2 sm:line-clamp-none">
          {description}
        </p>
      </div>

      {/* Responsive Grid: Vertical Stack on Mobile (< lg), Horizontal 2-Column on Laptop/PC (lg:) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 lg:gap-6 items-start">

        {/* ══════════════════════════════════════════════════════════════════════
            LEFT COLUMN (7 COLS ON LAPTOP/PC):
            STATE A: Empty Dropzone Canvas (When No File is Selected)
            STATE B: Rich Uploaded File Stage (When File is Uploaded or Processing)
        ══════════════════════════════════════════════════════════════════════ */}
        <div className="lg:col-span-7 xl:col-span-7 space-y-4">
          {hasFile ? (
            /* ── STATE B: UPLOADED FILE STUDIO STAGE (SHOWN ON LEFT SIDE) ── */
            <div
              {...activeStageRootProps}
              onKeyDown={(e: React.KeyboardEvent) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.stopPropagation();
                  return;
                }
                activeStageOrigKeyDown?.(e);
              }}
              className={`group relative rounded-lg sm:rounded-xl lg:rounded-3xl border-2 transition-all duration-300 min-h-[240px] sm:min-h-[280px] lg:min-h-[440px] flex flex-col justify-between overflow-hidden bg-white dark:bg-slate-900 shadow-xl hover:shadow-2xl ${isDragActive
                ? 'border-brand-500 bg-brand-50/40 dark:bg-brand-950/40 shadow-brand-500/20 scale-[1.01] ring-4 ring-brand-500/10'
                : 'border-slate-200/90 dark:border-slate-800'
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
              <div className="relative z-10 p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/60 dark:bg-slate-800/60">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-11 h-11 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center border shadow-xs flex-shrink-0 ${formatInfo.iconBg}`}
                  >
                    <FormatIcon className="w-5 h-5 sm:w-6 sm:h-6" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3
                        className="text-sm sm:text-base font-black text-slate-900 dark:text-white truncate max-w-[190px] sm:max-w-xs md:max-w-sm"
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
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                      {activeFileSize && <span>{activeFileSize}</span>}
                      {activeFileSize && <span>•</span>}
                      <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                        <span>{t('common.ready', 'Ready')}</span>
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
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-colors shadow-2xs cursor-pointer"
                    title="Choose a different file"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                    <span>{t('common.changeFile', 'Change File')}</span>
                  </button>
                  {onClearFile && (
                    <button
                      type="button"
                      onClick={onClearFile}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-red-50 dark:bg-red-950/60 hover:bg-red-100 dark:hover:bg-red-900/60 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900 transition-colors shadow-2xs cursor-pointer"
                      title="Remove file"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{t('common.remove', 'Remove')}</span>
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
                        <Upload className="w-3.5 h-3.5" />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-800">
                        <span className="relative flex h-2 w-2">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brand-400 opacity-75" />
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-brand-600" />
                        </span>
                        <span>AI Neural Pipeline Processing</span>
                      </div>
                      <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight">
                        {uploadStatusText || 'Analyzing Document with AI...'}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
                        Processing semantic context, tokens and content for{' '}
                        <span className="font-semibold text-slate-700 dark:text-slate-200">{activeFileName}</span>
                      </p>
                    </div>

                    {/* Progress Bar Animation */}
                    <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden border border-slate-200 dark:border-slate-700 max-w-xs mx-auto">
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
                      <div className="relative max-h-56 max-w-full overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 shadow-md mx-auto">
                        {formatInfo.label === 'PDF Document' || activeFileName.toLowerCase().endsWith('.pdf') ? (
                          <iframe src={filePreviewUrl} title={activeFileName} className="w-full h-56 border-0 bg-white dark:bg-slate-900" />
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
                        <div className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-emerald-500 text-white flex items-center justify-center ring-4 ring-white dark:ring-slate-900 shadow-xs">
                          <Check className="w-4 h-4 stroke-[3]" />
                        </div>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>Document Loaded &amp; Ready</span>
                      </div>
                      <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight truncate max-w-xs sm:max-w-sm mx-auto">
                        {activeFileName}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
                        Document successfully loaded. Configure options on the right console or drop a new file to replace.
                      </p>
                    </div>

                    {/* Specs Cards */}
                    <div className="grid grid-cols-2 gap-2.5 max-w-xs mx-auto text-left">
                      <div className="bg-slate-50/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 rounded-xl p-2.5">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Format</span>
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-200 font-mono">{formatInfo.label}</span>
                      </div>
                      <div className="bg-slate-50/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 rounded-xl p-2.5">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">File Size</span>
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-200 font-mono">{activeFileSize || 'Verified'}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* 3. Footer Strip */}
              <div className="relative z-10 px-4 sm:px-6 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/60 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                  <span>{t('common.encrypted', '256-Bit SSL Encrypted & Private')}</span>
                </span>
                <span className="font-mono text-[10px] text-slate-400">
                  Ctrl+V to replace • Drag file anywhere
                </span>
              </div>
            </div>
          ) : (
            /* ── STATE A: INITIAL EMPTY DROPZONE CANVAS ── */
            <div
              {...getRootProps()}
              className={`group relative rounded-lg sm:rounded-xl lg:rounded-3xl border-2 border-dashed p-3.5 sm:p-5 md:p-6 lg:p-12 text-center cursor-pointer transition-all duration-300 min-h-[170px] sm:min-h-[210px] md:min-h-[240px] lg:min-h-[440px] flex flex-col items-center justify-center overflow-hidden bg-white dark:bg-slate-900 shadow-xl hover:shadow-2xl ${isDragActive
                ? 'border-brand-500 bg-brand-50/40 dark:bg-brand-950/40 shadow-brand-500/20 scale-[1.01] ring-4 ring-brand-500/10'
                : 'border-slate-300 dark:border-slate-700 hover:border-brand-400 dark:hover:border-brand-500 hover:bg-slate-50/40 dark:hover:bg-slate-800/40'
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
              <div className="mb-2 lg:mb-5 flex justify-center relative z-10">
                <div
                  className={`w-10 h-10 sm:w-12 sm:h-12 lg:w-20 lg:h-20 rounded-lg sm:rounded-xl lg:rounded-3xl flex items-center justify-center transition-all duration-300 shadow-sm ${isDragActive
                    ? 'bg-brand-600 text-white scale-110 shadow-lg shadow-brand-500/30 ring-4 ring-brand-500/20'
                    : 'bg-gradient-to-b from-brand-50 to-slate-50 dark:from-slate-800 dark:to-slate-800/60 text-brand-600 dark:text-brand-400 border border-brand-200/80 dark:border-slate-700 group-hover:scale-105 group-hover:border-brand-300'
                    }`}
                >
                  <Upload className="w-5 h-5 sm:w-6 sm:h-6 lg:w-10 lg:h-10 transition-transform duration-300 group-hover:-translate-y-1" />
                </div>
              </div>

              <h2 className="text-base sm:text-lg lg:text-2xl font-black text-slate-900 dark:text-white mb-1 lg:mb-2 tracking-tight relative z-10">
                {isDragActive
                  ? dragActiveHeading || t('common.dropzoneActive', 'Release to Load Document!')
                  : heading || t('common.dragDrop', 'Drag & Drop File Here')}
              </h2>
              <p className="text-slate-500 dark:text-slate-400 text-xs lg:text-sm font-normal max-w-md mx-auto mb-3 lg:mb-6 leading-snug lg:leading-relaxed relative z-10 break-normal hyphens-none">
                {subtitle || t('common.dropzoneHint', 'or click anywhere on this canvas to browse files or press Ctrl+V to paste')}
              </p>

              {/* Primary Browse Button (The ONLY Selection Button on the Page) */}
              <div className="mb-2.5 lg:mb-6 relative z-10">
                <button
                  type="button"
                  className="inline-flex items-center justify-center gap-2 lg:gap-2.5 py-2 sm:py-2.5 lg:py-3.5 px-5 sm:px-6 lg:px-8 text-xs sm:text-sm lg:text-base font-bold rounded-xl bg-brand-600 hover:bg-brand-700 text-white shadow-md shadow-brand-500/20 hover:shadow-lg hover:shadow-brand-500/30 transition-all duration-200 cursor-pointer pointer-events-none transform group-hover:scale-[1.02]"
                >
                  <Upload className="w-4 h-4 lg:w-5 lg:h-5 shrink-0" />
                  <span>{buttonText || t('common.browseFiles', 'Browse From Computer')}</span>
                </button>
              </div>

              {/* Formats & Limit Footer */}
              <div className="flex flex-wrap items-center justify-center gap-1.5 max-w-lg mx-auto relative z-10">
                {acceptedFormats.map((f) => (
                  <span
                    key={f}
                    className="text-[10px] sm:text-[11px] px-2 sm:px-2.5 py-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md font-mono text-slate-700 dark:text-slate-300 font-semibold uppercase shadow-2xs"
                  >
                    {f}
                  </span>
                ))}
                {limitText ? (
                  <span className="text-[11px] sm:text-xs text-slate-400 dark:text-slate-500 font-mono ml-1.5 sm:ml-2">{limitText}</span>
                ) : maxSizeMB ? (
                  <span className="text-[11px] sm:text-xs text-slate-400 dark:text-slate-500 font-mono ml-1.5 sm:ml-2">Max {maxSizeMB}MB</span>
                ) : null}
              </div>

              <div className="hidden lg:block mt-4 text-xs text-slate-400 dark:text-slate-500 font-medium relative z-10">
                💡 Tip: You can also paste copied files directly with{' '}
                <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-mono font-bold text-[11px]">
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
          <div className="sticky top-24 rounded-lg sm:rounded-xl lg:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xl p-4 sm:p-5 space-y-3">

            {/* 1. Tool Identity Header */}
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-gradient-to-br from-brand-50 to-rose-50 dark:from-brand-950/60 dark:to-rose-950/40 border border-brand-200/80 dark:border-brand-800/80 flex items-center justify-center text-2xl flex-shrink-0 shadow-2xs">
                {typeof icon === 'string' ? (
                  <span className="text-2xl leading-none select-none">{icon}</span>
                ) : (
                  icon || <FileText className="w-6 h-6 text-brand-600 dark:text-brand-400" />
                )}
              </div>
              <div className="min-w-0">
                <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight leading-tight">
                  {title}
                </h2>
                <p className="text-slate-500 dark:text-slate-400 text-xs mt-1 leading-relaxed">
                  {description}
                </p>
              </div>
            </div>

            {/* 2. Content: Either Extra Fields (when file is uploaded) OR Studio Workflow & Capabilities Overview */}
            {hasFile && extraFieldsNode ? (
              <div className="space-y-3 text-left">
                {extraFieldsNode}
              </div>
            ) : (
              <div className="space-y-2.5 sm:space-y-3">
                <ToolSpecsCard
                  acceptedFormats={acceptedFormats}
                  limitText={limitText}
                  maxSizeMB={maxSizeMB}
                  engineName={engineName}
                />
                <ToolWorkflowSteps steps={workflowSteps} />
              </div>
            )}

            {/* 3. Security Guarantee Footer */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500 font-mono">
              <span className="flex items-center gap-1">
                <Lock className="w-3 h-3 text-slate-400 dark:text-slate-500" />
                <span>{t('toolDetails.ssl256', '256-bit SSL')}</span>
              </span>
              <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                <ShieldCheck className="w-3 h-3 text-emerald-500 dark:text-emerald-400" />
                <span>{t('toolDetails.zeroRetention', 'Zero-Retention')}</span>
              </span>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
};

export default ToolDropZone;
