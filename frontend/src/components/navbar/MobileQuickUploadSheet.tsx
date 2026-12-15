import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Camera,
  UploadCloud,
  X,
  Bot,
  ArrowRight,
  ArrowLeft,
  FileSignature,
  ChevronRight,
} from 'lucide-react';
import { formatBytes } from '@/utils/validation';
import { getConversionOptionsForFile, getFileBadgeInfo } from './mobileConversionOptions';

interface MobileQuickUploadSheetProps {
  open: boolean;
  selectedFile: File | null;
  selectedFiles: File[];
  pathname: string;
  onClose: () => void;
  onClearFile: () => void;
  onOpenCamera: () => void;
  onNavigate: (path: string, state?: Record<string, unknown>) => void;
}

export const MobileQuickUploadSheet: React.FC<MobileQuickUploadSheetProps> = ({
  open,
  selectedFile,
  selectedFiles,
  pathname,
  onClose,
  onClearFile,
  onOpenCamera,
  onNavigate,
}) => {
  const fromPath = pathname + (typeof window !== 'undefined' ? window.location.search || '' : '');

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 md:hidden flex flex-col justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-950/40 backdrop-blur-xs"
            aria-hidden="true"
          />
          <motion.div
            data-testid="mobile-quick-upload-sheet"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 300 }}
            className="relative w-full bg-white dark:bg-slate-900 border-t border-slate-200/90 dark:border-slate-800 rounded-t-3xl px-3.5 pt-2.5 pb-4 sm:px-5 sm:pt-3 sm:pb-5 shadow-2xl z-10 max-h-[calc(100dvh-6.5rem-var(--network-banner-height,0px))] overflow-y-auto no-scrollbar"
          >
            <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-2.5" />

            {selectedFile ? (
              <div>
                <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={onClearFile}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 px-3 py-1.5 rounded-xl transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back</span>
                  </button>

                  <div className="text-center">
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Convert File</h3>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">Choose target conversion format</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onClearFile();
                    }}
                    className="p-1.5 rounded-full text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                    aria-label="Close"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center justify-between p-3.5 rounded-2xl bg-gradient-to-r from-slate-50 to-indigo-50/40 dark:from-slate-800/80 dark:to-indigo-950/30 border border-slate-200/90 dark:border-slate-700 mb-4 shadow-xs">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-11 h-11 rounded-xl flex items-center justify-center font-bold text-xs shadow-xs flex-shrink-0 ${getFileBadgeInfo(selectedFile.name).bg}`}>
                      {getFileBadgeInfo(selectedFile.name).label}
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate max-w-[200px] sm:max-w-xs" title={selectedFile.name}>
                        {selectedFile.name}
                      </h4>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                          {formatBytes(selectedFile.size)}
                        </span>
                        <span className="w-1 h-1 rounded-full bg-slate-300 dark:bg-slate-600" />
                        <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 uppercase">
                          Ready to convert
                        </span>
                      </div>
                    </div>
                  </div>

                  <label
                    htmlFor="mobile-file-browse"
                    className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 bg-white dark:bg-slate-800 border border-indigo-200/80 dark:border-indigo-800/80 hover:bg-indigo-50 dark:hover:bg-slate-700 px-2.5 py-1.5 rounded-xl transition-colors cursor-pointer flex-shrink-0"
                  >
                    Change
                  </label>
                </div>

                <div className="flex items-center justify-between mb-2.5 px-0.5">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                    Convert To Format
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                    Select your target format
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2 max-h-[42vh] overflow-y-auto no-scrollbar pr-0.5 mb-2.5">
                  {getConversionOptionsForFile(selectedFile).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        onClose();
                        onClearFile();
                        onNavigate(opt.route, {
                          initialFile: selectedFile,
                          incomingFile: selectedFile,
                          incomingFiles: [selectedFile],
                          from: fromPath,
                        });
                      }}
                      className="w-full flex items-center justify-between p-3 rounded-2xl bg-white dark:bg-slate-800/90 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-500 active:scale-[0.99] transition-all cursor-pointer group text-left shadow-2xs hover:shadow-xs"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center border shadow-xs group-hover:scale-105 transition-transform flex-shrink-0 ${opt.iconBg}`}>
                          {opt.icon}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h5 className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                              {opt.label}
                            </h5>
                            <span className={`text-[9px] font-extrabold px-1.5 py-0.2 rounded-md border ${opt.badgeColor}`}>
                              {opt.ext}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate mt-0.5">
                            {opt.description}
                          </p>
                        </div>
                      </div>

                      <div className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-700 group-hover:bg-indigo-100 dark:group-hover:bg-indigo-900/60 text-slate-400 dark:text-slate-300 group-hover:text-indigo-600 dark:group-hover:text-indigo-300 flex items-center justify-center transition-colors flex-shrink-0 ml-2">
                        <ChevronRight className="w-4 h-4" />
                      </div>
                    </button>
                  ))}
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      const filesToPass = selectedFiles.length > 0 ? selectedFiles : [selectedFile];
                      onClose();
                      onClearFile();
                      onNavigate('/batch-converter', {
                        incomingFiles: filesToPass,
                        from: fromPath,
                      });
                    }}
                    className="text-xs text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Need batch queue for multiple files? Open Batch Converter</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="min-w-0">
                    <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight leading-snug">Upload & Create</h3>
                    <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-medium leading-snug">Scan documents, take photos, or select files</p>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    className="p-1.5 rounded-full text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer shrink-0"
                    aria-label="Close"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-2 mb-2.5">
                  <button
                    type="button"
                    onClick={onOpenCamera}
                    className="w-full flex items-center justify-between p-2.5 sm:p-3 rounded-2xl bg-white dark:bg-slate-800/90 hover:bg-brand-50/50 dark:hover:bg-slate-800 border border-slate-200/90 dark:border-slate-700 hover:border-brand-400 dark:hover:border-brand-500/60 active:scale-[0.99] transition-all shadow-xs hover:shadow-md cursor-pointer group text-left"
                  >
                    <div className="flex items-center gap-2.5 sm:gap-3 flex-1 min-w-0">
                      <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-gradient-to-tr from-brand-700 to-brand-500 text-white flex items-center justify-center shadow-md shadow-brand-500/20 group-hover:scale-105 transition-transform flex-shrink-0">
                        <Camera className="w-5 h-5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <h4 className="text-sm font-bold text-slate-900 dark:text-white group-hover:text-brand-700 dark:group-hover:text-brand-400 transition-colors whitespace-nowrap">
                            Take Photo / Scan
                          </h4>
                          <span className="text-[10px] bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-400 font-bold px-2 py-0.5 rounded-full border border-brand-200/80 dark:border-brand-800/70 whitespace-nowrap shrink-0">
                            Live Camera
                          </span>
                        </div>
                        <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-medium leading-snug whitespace-normal">
                          Open live camera on mobile, tablet or laptop
                        </p>
                      </div>
                    </div>
                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-slate-100 dark:bg-slate-700 group-hover:bg-brand-100 dark:group-hover:bg-brand-950/60 text-slate-400 dark:text-slate-300 group-hover:text-brand-600 dark:group-hover:text-brand-400 flex items-center justify-center transition-colors flex-shrink-0 ml-2">
                      <ArrowRight className="w-4 h-4" />
                    </div>
                  </button>

                  <label
                    htmlFor="mobile-file-browse"
                    className="flex items-center justify-between p-2.5 sm:p-3 rounded-2xl bg-white dark:bg-slate-800/90 hover:bg-slate-50/80 dark:hover:bg-slate-800 border border-slate-200/90 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-600 active:scale-[0.99] transition-all shadow-xs hover:shadow-md cursor-pointer group"
                  >
                    <div className="flex items-center gap-2.5 sm:gap-3 flex-1 min-w-0">
                      <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-gradient-to-tr from-slate-800 to-slate-950 text-white flex items-center justify-center shadow-md shadow-slate-900/20 group-hover:scale-105 transition-transform flex-shrink-0">
                        <UploadCloud className="w-5 h-5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <h4 className="text-sm font-bold text-slate-900 dark:text-white group-hover:text-slate-950 dark:group-hover:text-white transition-colors whitespace-nowrap">
                            Upload Files
                          </h4>
                          <span className="text-[10px] bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold px-2 py-0.5 rounded-full border border-slate-200/80 dark:border-slate-600 whitespace-nowrap shrink-0">
                            All Formats
                          </span>
                        </div>
                        <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-medium leading-snug whitespace-normal">
                          PDF, Word, Excel, images, audio, video & all types
                        </p>
                      </div>
                    </div>
                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-slate-100 dark:bg-slate-700 group-hover:bg-slate-200 dark:group-hover:bg-slate-600 text-slate-400 dark:text-slate-300 group-hover:text-slate-800 dark:group-hover:text-white flex items-center justify-center transition-colors flex-shrink-0 ml-2">
                      <ArrowRight className="w-4 h-4" />
                    </div>
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigate('/tools/pdf/edit', { from: fromPath });
                    }}
                    className="p-2.5 sm:p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 hover:bg-emerald-50/50 dark:hover:bg-slate-800 text-left border border-slate-200/80 dark:border-slate-700 hover:border-emerald-300 dark:hover:border-emerald-600/50 transition-all cursor-pointer group flex flex-col justify-start h-full"
                  >
                    <div className="flex items-center gap-1.5 mb-1 min-w-0">
                      <div className="p-1 rounded-md bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 group-hover:bg-emerald-200 transition-colors shrink-0">
                        <FileSignature className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      </div>
                      <span className="text-[11px] sm:text-xs font-bold leading-tight text-slate-900 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors whitespace-nowrap">
                        Edit & Sign PDF
                      </span>
                    </div>
                    <p className="text-[10.5px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-medium leading-snug">
                      Sign, fill forms & edit text
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigate('/tools/ai/ask', { from: fromPath });
                    }}
                    className="p-2.5 sm:p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 hover:bg-amber-50/50 dark:hover:bg-slate-800 text-left border border-slate-200/80 dark:border-slate-700 hover:border-amber-300 dark:hover:border-amber-500/50 transition-all cursor-pointer group flex flex-col justify-start h-full"
                  >
                    <div className="flex items-center gap-1.5 mb-1 min-w-0">
                      <div className="p-1 rounded-md bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300 group-hover:bg-amber-200 transition-colors shrink-0">
                        <Bot className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      </div>
                      <span className="text-[11px] sm:text-xs font-bold leading-tight text-slate-900 dark:text-white group-hover:text-amber-700 dark:group-hover:text-amber-400 transition-colors whitespace-nowrap">
                        AI Document Chat
                      </span>
                    </div>
                    <p className="text-[10.5px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-medium leading-snug">
                      Ask questions to files
                    </p>
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
