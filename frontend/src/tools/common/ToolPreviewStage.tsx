// DocuFlow AI — Reusable Tool Preview Stage Component
import React from 'react';
import { FileText, RefreshCw, X, Loader2, Zap, FileCode, CheckCircle } from 'lucide-react';

export interface ToolPreviewStageProps {
  file: File;
  preview: string | null;
  activeFileType: string;
  pdfThumb: string | null;
  pdfPageCount: number | null;
  isLoadingThumb: boolean;
  replaceInputRef: React.RefObject<HTMLInputElement>;
  acceptedMimeTypes: string;
  onReplaceFile: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onClear: () => void;
  canvasContent?: React.ReactNode | ((context: any) => React.ReactNode);
  canvasContext?: any;
}

export const ToolPreviewStage: React.FC<ToolPreviewStageProps> = ({
  file,
  preview,
  activeFileType,
  pdfThumb,
  pdfPageCount,
  isLoadingThumb,
  replaceInputRef,
  acceptedMimeTypes,
  onReplaceFile,
  onClear,
  canvasContent,
  canvasContext,
}) => {
  return (
    <div className="lg:col-span-6 xl:col-span-6 space-y-4">
      {/* Hidden file input for 1-click file replacement */}
      <input
        type="file"
        ref={replaceInputRef}
        className="hidden"
        id="replace-file-input"
        accept={acceptedMimeTypes}
        onChange={onReplaceFile}
      />

      <div className="space-y-4">
        {/* 1. Stage Top Action Strip */}
        <div className="rounded-2xl bg-white border border-slate-200/90 p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-brand-50 border border-brand-100 flex items-center justify-center text-brand-600 flex-shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h4 className="text-slate-900 font-bold text-sm truncate max-w-xs sm:max-w-md" title={file.name}>
                {file.name}
              </h4>
              <div className="flex items-center gap-2 text-xs text-slate-500 font-mono">
                <span>{(file.size / 1024 / 1024).toFixed(2)} MB</span>
                {pdfPageCount && <span>• {pdfPageCount} {pdfPageCount === 1 ? 'Page' : 'Pages'}</span>}
                <span>•</span>
                <span className="text-brand-600 font-semibold uppercase">{file.name.split('.').pop()}</span>
              </div>
            </div>
          </div>

          {/* Fast Swap / Clear Buttons */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => replaceInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-colors cursor-pointer"
              title="Replace with another file"
            >
              <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
              <span>Replace</span>
            </button>
            <button
              type="button"
              onClick={onClear}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 transition-colors cursor-pointer"
              title="Remove file"
            >
              <X className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          </div>
        </div>

        {/* 2. Interactive Preview Canvas */}
        {canvasContent ? (
          typeof canvasContent === 'function' ? (
            canvasContent(canvasContext)
          ) : (
            canvasContent
          )
        ) : (
          <div className="rounded-3xl bg-slate-950/95 border border-slate-800 p-4 sm:p-6 shadow-2xl overflow-hidden relative min-h-[420px] flex items-center justify-center select-none">
            {/* Subtle Canvas Dot Grid */}
            <div
              className="absolute inset-0 opacity-15 pointer-events-none"
              style={{
                backgroundImage: 'radial-gradient(circle at 1px 1px, #60a5fa 1px, transparent 0)',
                backgroundSize: '20px 20px',
              }}
            />

            {/* PDF Visual Stage */}
            {activeFileType === 'pdf' && (
              <div className="w-full flex flex-col items-center justify-center relative z-10 py-2">
                {isLoadingThumb ? (
                  <div className="flex flex-col items-center gap-2 text-slate-400 py-16">
                    <Loader2 className="w-8 h-8 animate-spin text-brand-400" />
                    <span className="text-xs font-mono">Rendering document canvas...</span>
                  </div>
                ) : pdfThumb ? (
                  <div className="relative group">
                    <div className="bg-white rounded-lg shadow-2xl border border-white/20 p-1.5 overflow-hidden max-w-[85vw] sm:max-w-md">
                      <img
                        src={pdfThumb}
                        alt="PDF Page 1 Preview"
                        className="w-full max-h-[440px] object-contain rounded"
                      />
                    </div>
                    <div className="absolute top-3 right-3 bg-slate-900/90 text-white text-[10px] font-mono px-2 py-0.5 rounded-md border border-slate-700 shadow-md">
                      PAGE 1
                    </div>
                  </div>
                ) : preview ? (
                  <iframe
                    src={`${preview}#toolbar=0&navpanes=0&scrollbar=0`}
                    title="PDF Document Preview"
                    className="w-full h-[440px] rounded-2xl border border-slate-800 bg-white shadow-2xl"
                  />
                ) : null}
              </div>
            )}

            {/* Image Visual Stage */}
            {activeFileType === 'image' && preview && (
              <div className="w-full flex items-center justify-center p-2 relative z-10">
                <img
                  src={preview}
                  alt="Loaded Image Preview"
                  className="max-h-[440px] max-w-full object-contain rounded-xl shadow-2xl border border-white/10"
                />
              </div>
            )}

            {/* Video Visual Stage */}
            {activeFileType === 'video' && preview && (
              <div className="w-full max-w-xl relative z-10">
                <video controls className="w-full max-h-[420px] rounded-xl shadow-2xl bg-black">
                  <source src={preview} />
                </video>
              </div>
            )}

            {/* Audio Visual Stage */}
            {activeFileType === 'audio' && preview && (
              <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl space-y-4 relative z-10 text-center">
                <div className="w-16 h-16 rounded-2xl bg-brand-500/20 text-brand-400 border border-brand-500/30 flex items-center justify-center mx-auto">
                  <Zap className="w-8 h-8" />
                </div>
                <div>
                  <h4 className="text-white font-bold text-sm truncate">{file.name}</h4>
                  <p className="text-xs text-slate-400 font-mono mt-0.5">{(file.size / 1024 / 1024).toFixed(2)} MB Audio</p>
                </div>
                <audio controls className="w-full" id="audio-preview">
                  <source src={preview} />
                </audio>
              </div>
            )}

            {/* Generic Document Visual Stage */}
            {(activeFileType === 'document' || activeFileType === 'none') && (
              <div className="text-center p-8 space-y-3 relative z-10">
                <div className="w-16 h-16 rounded-3xl bg-brand-500/10 border border-brand-500/30 text-brand-400 flex items-center justify-center mx-auto">
                  <FileCode className="w-8 h-8" />
                </div>
                <div>
                  <h4 className="text-white font-bold text-base truncate max-w-xs sm:max-w-sm mx-auto">{file.name}</h4>
                  <p className="text-xs text-slate-400 font-mono mt-1">
                    {(file.size / 1024 / 1024).toFixed(2)} MB • Ready for processing
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                  <CheckCircle className="w-3.5 h-3.5" />
                  <span>File Verified & Ready</span>
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default ToolPreviewStage;
