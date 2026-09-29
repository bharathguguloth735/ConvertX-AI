import React, { useState, useCallback, useEffect, useRef } from 'react';
import { useDropzone } from 'react-dropzone';
import { motion } from 'framer-motion';
import {
  Upload, X, FileText, CheckCircle, AlertCircle, Download,
  RefreshCw, Loader2, Layers, Info, ArrowUp, ArrowDown, Copy,
  Check, Lock, Plus
} from 'lucide-react';
import { uploadWithProgress, getUserFriendlyErrorMessage } from '@/api/client';
import { Link } from 'react-router-dom';
import { useAuthStore } from '@/store/authStore';
import toast from 'react-hot-toast';
import { getDownloadUrlWithToken, downloadFile } from '@/utils/downloadHelper';
import BackToToolsButton from '@/components/BackToToolsButton';

export const PDFMergerTool: React.FC = () => {
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isCopied, setIsCopied] = useState(false);
  const [hideGuestBanner, setHideGuestBanner] = useState(false);

  const addMoreInputRef = useRef<HTMLInputElement>(null);
  const { isAuthenticated } = useAuthStore();

  const onDrop = useCallback((accepted: File[]) => {
    const validPdfs = accepted.filter(
      (f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name)
    );

    if (validPdfs.length === 0) {
      toast.error('Only PDF files are accepted.');
      return;
    }

    setFiles((prev) => {
      const combined = [...prev, ...validPdfs];
      if (combined.length > 20) {
        toast.error('Maximum 20 PDFs can be merged at once.');
        return combined.slice(0, 20);
      }
      return combined;
    });

    setResult(null);
    setError(null);
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'application/pdf': ['.pdf'] },
    maxFiles: 20,
    multiple: true,
  });

  // Global Clipboard Paste Handler (Ctrl+V)
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const pastedFiles: File[] = [];
      for (let i = 0; i < items.length; i++) {
        if (items[i].kind === 'file') {
          const f = items[i].getAsFile();
          if (f && (f.type === 'application/pdf' || /\.pdf$/i.test(f.name))) {
            pastedFiles.push(f);
          }
        }
      }
      if (pastedFiles.length > 0) {
        onDrop(pastedFiles);
        toast.success(`Loaded ${pastedFiles.length} PDF(s) from clipboard!`);
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [onDrop]);

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const moveFile = (index: number, direction: 'up' | 'down') => {
    setFiles((prev) => {
      const newFiles = [...prev];
      const targetIndex = direction === 'up' ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= newFiles.length) return prev;
      const temp = newFiles[index];
      newFiles[index] = newFiles[targetIndex];
      newFiles[targetIndex] = temp;
      return newFiles;
    });
  };

  const handleProcess = async () => {
    if (files.length < 2) {
      toast.error('Please add at least 2 PDF files to merge.');
      return;
    }

    setUploading(true);
    setError(null);
    setUploadPercent(0);

    try {
      const formData = new FormData();
      files.forEach((f) => formData.append('files', f));

      const { data } = await uploadWithProgress('/pdf/merge', formData, setUploadPercent);
      setResult(data);
      toast.success('PDFs merged successfully!');
    } catch (err: unknown) {
      const msg = getUserFriendlyErrorMessage(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  const reset = () => {
    setFiles([]);
    setResult(null);
    setError(null);
    setUploadPercent(0);
  };

  // Keyboard shortcut listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');

      if (e.key === 'Enter' && !isInput) {
        if (files.length >= 2 && !uploading && !result) {
          e.preventDefault();
          handleProcess();
        }
      } else if (e.key === 'Escape') {
        if (files.length > 0 && !uploading) {
          reset();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const totalSizeBytes = files.reduce((acc, f) => acc + f.size, 0);

  const handleCopyLink = () => {
    if (!result?.download_url) return;
    const url = getDownloadUrlWithToken(String(result.download_url), String(result.filename || 'merged.pdf'));
    navigator.clipboard.writeText(url);
    setIsCopied(true);
    toast.success('Download link copied!');
    setTimeout(() => setIsCopied(false), 2000);
  };

  return (
    <div className="min-h-screen pt-28 sm:pt-32 pb-20 px-4 sm:px-6 lg:px-8 relative z-10 text-slate-900">
      <div className="max-w-7xl mx-auto space-y-6">
        
        {/* Top Command Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200/80">
          <div className="flex items-center gap-3">
            <BackToToolsButton defaultCategory="pdf" />
            <div className="h-5 w-px bg-slate-200 hidden sm:block" />
            <div className="flex items-center gap-2 text-xs font-mono text-slate-500">
              <span className="font-semibold text-slate-700">Merge PDF</span>
              <span>•</span>
              <span className="text-slate-400">Workbench Studio</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="hidden md:flex items-center gap-1.5 text-[11px] font-mono text-slate-500 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-lg">
              <span>Shortcuts:</span>
              <kbd className="bg-white px-1.5 py-0.5 rounded border border-slate-300 shadow-2xs font-semibold text-slate-700">Enter ↵</kbd>
              <span>Merge</span>
              <kbd className="bg-white px-1.5 py-0.5 rounded border border-slate-300 shadow-2xs font-semibold text-slate-700">Esc</kbd>
              <span>Reset</span>
            </div>

            <div className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 shadow-2xs">
              <Layers className="w-3.5 h-3.5 text-blue-600" />
              <span>PDF Studio • Fast & Lossless</span>
            </div>
          </div>
        </div>

        {/* Slim Guest Banner */}
        {!isAuthenticated && !hideGuestBanner && (
          <div className="rounded-xl px-4 py-2.5 bg-gradient-to-r from-blue-50/90 via-indigo-50/70 to-slate-50 border border-blue-200/80 flex items-center justify-between gap-3 text-xs sm:text-sm text-slate-700 shadow-2xs">
            <div className="flex items-center gap-2 min-w-0">
              <Info className="w-4 h-4 text-blue-600 flex-shrink-0" />
              <p className="truncate">
                <span className="font-semibold text-slate-900">Guest Mode:</span> Merged files are processed securely. {' '}
                <Link to="/login" className="font-bold text-blue-600 hover:underline">Login</Link> or{' '}
                <Link to="/register" className="font-bold text-blue-600 hover:underline">Create Account</Link> to save to dashboard history.
              </p>
            </div>
            <button
              onClick={() => setHideGuestBanner(true)}
              className="text-slate-400 hover:text-slate-600 p-1 rounded-md hover:bg-slate-200/60 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Dynamic Studio Workbench: Centered Hero Dropzone when empty, or 2-Column Responsive Studio Workbench */}
        {files.length === 0 && !result ? (
          <div className="max-w-3xl mx-auto space-y-8 text-center pt-2">
            {/* Centered Tool Hero */}
            <div className="space-y-3">
              <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-blue-50 to-indigo-50 border border-blue-200/80 flex items-center justify-center text-3xl mx-auto shadow-md">
                <Layers className="w-8 h-8 text-blue-600" />
              </div>
              <h1 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
                Merge PDF Files
              </h1>
              <p className="text-slate-600 text-sm sm:text-base max-w-xl mx-auto font-medium">
                Combine multiple PDF documents into a single structured, high-quality PDF file in seconds.
              </p>
            </div>

            {/* Centered Large Dropzone */}
            <div
              {...getRootProps()}
              id="file-drop-zone"
              className={`relative rounded-2xl sm:rounded-3xl border-2 border-dashed p-6 sm:p-10 md:p-14 text-center cursor-pointer transition-all duration-300 min-h-[280px] sm:min-h-[360px] flex flex-col items-center justify-center overflow-hidden bg-white shadow-xl ${
                isDragActive
                  ? 'border-blue-500 bg-blue-50/40 shadow-blue-500/20 scale-[1.01]'
                  : 'border-slate-300 hover:border-blue-500 hover:bg-slate-50/50'
              }`}
            >
              <input {...getInputProps()} id="main-file-input" />

              {/* Geometric Grid Background */}
              <div
                className="absolute inset-0 opacity-20 pointer-events-none"
                style={{
                  backgroundImage: 'radial-gradient(circle at 1px 1px, #3b82f6 1px, transparent 0)',
                  backgroundSize: '24px 24px',
                }}
              />

              {/* Upload Icon */}
              <div className="relative mb-5">
                <div
                  className={`w-20 h-20 rounded-3xl mx-auto flex items-center justify-center transition-all duration-300 shadow-md ${
                    isDragActive
                      ? 'bg-blue-600 text-white scale-110 shadow-blue-500/30'
                      : 'bg-gradient-to-br from-blue-50 via-indigo-50 to-white text-blue-600 border border-blue-200'
                  }`}
                >
                  <Upload className="w-10 h-10" />
                </div>
                <div className="absolute -bottom-2 -right-2 bg-blue-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow">
                  CONVERTX
                </div>
              </div>

              <h2 className="text-xl sm:text-2xl font-black text-slate-900 mb-2 tracking-tight">
                {isDragActive ? 'Release to Add PDFs!' : 'Drag & Drop PDF Files to Merge'}
              </h2>
              <p className="text-slate-500 text-sm font-medium max-w-md mb-6">
                Select 2 or more PDF documents to combine into a single seamless file
              </p>

              {/* Primary Browse Button */}
              <button
                type="button"
                className="btn-primary py-3 px-8 text-sm font-bold rounded-2xl shadow-md shadow-blue-500/20 mb-6 cursor-pointer pointer-events-none"
              >
                <Upload className="w-4 h-4 mr-2" />
                <span>Choose PDF Files</span>
              </button>

              {/* Formats & Limit Footer */}
              <div className="flex flex-wrap items-center justify-center gap-1.5 max-w-lg">
                <span className="text-[11px] px-2.5 py-0.5 bg-slate-100 border border-slate-200 rounded-md font-mono text-slate-700 font-semibold uppercase shadow-2xs">
                  PDF
                </span>
                <span className="text-[11px] px-2.5 py-0.5 bg-slate-100 border border-slate-200 rounded-md font-mono text-slate-700 font-semibold uppercase shadow-2xs">
                  Up to 20 files
                </span>
                <span className="text-xs text-slate-400 font-mono ml-2">Max 50MB each • Lossless Quality</span>
              </div>

              <div className="mt-4 text-[11px] text-slate-400 font-medium">
                💡 Tip: You can also paste copied files directly with <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600 font-mono font-bold">Ctrl+V</kbd>
              </div>
            </div>
          </div>
        ) : (
          /* 2-Column Responsive Studio Workbench (Files Queued or Result Ready) */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            
            {/* LEFT COLUMN: Document Canvas & Multi-PDF Organizer */}
            <div className="lg:col-span-6 xl:col-span-6 space-y-4">
              <input
                type="file"
                ref={addMoreInputRef}
                className="hidden"
                multiple
                accept="application/pdf,.pdf"
                onChange={(e) => {
                  if (e.target.files) {
                    onDrop(Array.from(e.target.files));
                  }
                }}
              />

              {/* Active Multi-PDF Canvas Organizer */}
              <div className="space-y-4">
                {/* Canvas Header Bar */}
                <div className="rounded-2xl bg-white border border-slate-200/90 p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
                  <div>
                    <h4 className="text-slate-900 font-bold text-sm">
                      Document Sequence ({files.length} PDFs)
                    </h4>
                    <p className="text-xs text-slate-500">
                      Files will be merged in the exact order shown below. Use arrows to reorder.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => addMoreInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add More</span>
                    </button>
                    <button
                      type="button"
                      onClick={reset}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Clear All</span>
                    </button>
                  </div>
                </div>

                {/* Document Cards List */}
                <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
                  {files.map((file, index) => (
                    <motion.div
                      key={`${file.name}-${index}`}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="rounded-2xl p-3.5 sm:p-4 flex items-center gap-3.5 border border-slate-200/90 bg-white shadow-xs hover:border-blue-300 transition-colors"
                    >
                      <div className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center font-bold text-xs font-mono text-blue-700 flex-shrink-0">
                        {index + 1}
                      </div>

                      <div className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center text-slate-600 flex-shrink-0">
                        <FileText className="w-5 h-5 text-blue-600" />
                      </div>

                      <div className="flex-1 min-w-0">
                        <p className="text-slate-900 font-bold text-sm truncate" title={file.name}>
                          {file.name}
                        </p>
                        <p className="text-slate-500 text-xs font-mono">
                          {(file.size / 1024 / 1024).toFixed(2)} MB
                        </p>
                      </div>

                      {/* Move Up / Down Buttons */}
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveFile(index, 'up')}
                          disabled={index === 0}
                          className="p-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                          title="Move up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveFile(index, 'down')}
                          disabled={index === files.length - 1}
                          className="p-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                          title="Move down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeFile(index)}
                          className="p-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-600 cursor-pointer ml-1"
                          title="Remove file"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </motion.div>
                  ))}
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Control Console & Action Deck */}
            <div className="lg:col-span-6 xl:col-span-6">
              <div className="sticky top-24 space-y-5">
                <div className="rounded-3xl bg-white border border-slate-200/90 shadow-xl p-6 sm:p-7 space-y-6">
                  
                  {/* Header */}
                  <div className="flex items-start gap-3.5 pb-4 border-b border-slate-100">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center text-2xl flex-shrink-0 shadow-sm">
                      <Layers className="w-6 h-6" />
                    </div>
                    <div>
                      <h2 className="text-xl font-black text-slate-900 tracking-tight">Merge PDF Files</h2>
                      <p className="text-slate-500 text-xs mt-0.5">Combine documents into one structured PDF</p>
                    </div>
                  </div>

                  {/* Queue Summary */}
                  <div className="grid grid-cols-2 gap-2 text-center text-xs font-mono">
                    <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
                      <div className="text-slate-400 text-[10px] uppercase">Selected Files</div>
                      <div className="text-slate-900 font-black text-base mt-0.5">
                        {files.length} {files.length === 1 ? 'File' : 'Files'}
                      </div>
                    </div>
                    <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
                      <div className="text-slate-400 text-[10px] uppercase">Combined Size</div>
                      <div className="text-blue-600 font-black text-base mt-0.5">
                        {(totalSizeBytes / 1024 / 1024).toFixed(2)} MB
                      </div>
                    </div>
                  </div>

                  {/* Error Banner */}
                  {error && (
                    <div className="rounded-2xl p-4 border border-red-200 bg-red-50 text-xs text-red-600 flex items-start gap-2.5">
                      <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  {/* Action Button */}
                  {!result && (
                    <div className="space-y-3 pt-1">
                      <button
                        id="merge-process-btn"
                        onClick={handleProcess}
                        disabled={files.length < 2 || uploading}
                        className={`w-full py-4 text-base font-black flex items-center justify-center gap-2 rounded-2xl shadow-lg transition-all ${
                          files.length < 2
                            ? 'bg-slate-100 border border-slate-200/90 text-slate-500 font-bold cursor-not-allowed shadow-2xs'
                            : 'btn-primary text-white shadow-blue-500/25 hover:shadow-blue-500/40 hover:scale-[1.01] cursor-pointer'
                        }`}
                      >
                        {uploading ? (
                          <>
                            <Loader2 className="w-5 h-5 animate-spin" />
                            <span>Merging {files.length} PDFs ({uploadPercent}%)</span>
                          </>
                        ) : (
                          <>
                            <Layers className={`w-5 h-5 ${files.length < 2 ? 'text-slate-400' : 'text-white'}`} />
                            <span>Merge {files.length} PDFs</span>
                            <span className={`hidden sm:inline-block ml-auto text-[10px] uppercase font-mono px-2 py-0.5 rounded font-bold ${files.length < 2 ? 'bg-slate-200 text-slate-600' : 'bg-white/20 text-white'}`}>
                              Enter ↵
                            </span>
                          </>
                        )}
                      </button>

                      {files.length === 1 && (
                        <p className="text-[11px] text-amber-600 text-center font-medium">
                          ⚠️ Please add at least 1 more PDF to merge
                        </p>
                      )}

                      {uploading && (
                        <div className="w-full bg-slate-100 border border-slate-200 rounded-full h-2 overflow-hidden p-0.5">
                          <motion.div
                            className="h-full rounded-full bg-gradient-to-r from-blue-600 to-indigo-600"
                            initial={{ width: 0 }}
                            animate={{ width: `${uploadPercent}%` }}
                            transition={{ duration: 0.3 }}
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {/* Results Deck */}
                  {result && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="space-y-4 pt-1"
                    >
                      <div className="rounded-2xl p-5 border border-emerald-200 bg-emerald-50/70 space-y-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-600 border border-emerald-200 flex items-center justify-center">
                            <CheckCircle className="w-6 h-6" />
                          </div>
                          <div>
                            <h4 className="text-slate-900 font-black text-base">Merge Successful!</h4>
                            <p className="text-slate-500 text-xs font-mono">
                              {result.size ? `${((result.size as number) / 1024 / 1024).toFixed(2)} MB` : ''}
                              {result.pages ? ` • ${String(result.pages)} Pages Total` : ''}
                            </p>
                          </div>
                        </div>

                        {Boolean(result.download_url) && (
                          <a
                            id="download-merged-pdf-btn"
                            href={getDownloadUrlWithToken(
                              String(result.download_url),
                              result.filename ? String(result.filename) : 'merged.pdf'
                            )}
                            download={String(result.filename || 'merged.pdf')}
                            onClick={(e) => {
                              e.preventDefault();
                              downloadFile(
                                String(result.download_url),
                                result.filename ? String(result.filename) : 'merged.pdf'
                              );
                            }}
                            className="btn-primary w-full py-3.5 text-sm font-bold flex items-center justify-center gap-2 rounded-xl shadow-md shadow-blue-500/25 cursor-pointer"
                          >
                            <Download className="w-4 h-4" />
                            <span>Download Merged PDF</span>
                          </a>
                        )}

                        <div className="flex items-center gap-2 pt-1">
                          {Boolean(result.download_url) && (
                            <button
                              type="button"
                              onClick={handleCopyLink}
                              className="flex-1 py-2 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                            >
                              {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-500" />}
                              <span>{isCopied ? 'Copied' : 'Copy Link'}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={reset}
                            className="flex-1 py-2 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
                            <span>Merge More</span>
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  )}

                  {/* Security Footer */}
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400 font-mono">
                    <span className="flex items-center gap-1">
                      <Lock className="w-3 h-3" />
                      <span>256-bit SSL</span>
                    </span>
                    <span>Zero-Retention</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default PDFMergerTool;
