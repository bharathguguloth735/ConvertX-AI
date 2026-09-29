import React, { useState, useCallback, useEffect, useRef } from 'react';
import { useDropzone } from 'react-dropzone';
import {
  Upload, FileImage, Download, Loader2, X, Plus, Sparkles,
  Lock, CheckCircle, RefreshCw, Copy, Check
} from 'lucide-react';
import api from '@/api/client';
import toast from 'react-hot-toast';
import { getDownloadUrlWithToken, downloadFile } from '@/utils/downloadHelper';
import BackToToolsButton from '@/components/BackToToolsButton';

export const ImagesToPDFTool: React.FC = () => {
  const [files, setFiles] = useState<File[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [result, setResult] = useState<{ download_url: string; filename: string; size: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isCopied, setIsCopied] = useState(false);
  const addMoreRef = useRef<HTMLInputElement>(null);

  // Settings
  const [pageSize, setPageSize] = useState<'fit' | 'a4' | 'letter'>('a4');
  const [orientation, setOrientation] = useState<'auto' | 'portrait' | 'landscape'>('auto');
  const [margin, setMargin] = useState<'none' | 'small' | 'large'>('small');
  const [quality, setQuality] = useState<'original' | 'high' | 'medium'>('high');

  const onDrop = useCallback((acceptedFiles: File[]) => {
    const validImages = acceptedFiles.filter((f) => f.type.startsWith('image/'));
    if (validImages.length === 0) {
      toast.error('Only image files (JPG, PNG, WebP) are allowed');
      return;
    }

    setFiles((prev) => {
      const combined = [...prev, ...validImages];
      if (combined.length > 20) {
        toast.error('Maximum 20 images allowed');
        return combined.slice(0, 20);
      }
      return combined;
    });

    setResult(null);
    setError(null);
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'image/*': ['.jpg', '.jpeg', '.png', '.webp'],
    },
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
          if (f && f.type.startsWith('image/')) {
            pastedFiles.push(f);
          }
        }
      }
      if (pastedFiles.length > 0) {
        onDrop(pastedFiles);
        toast.success(`Loaded ${pastedFiles.length} photo(s) from clipboard!`);
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [onDrop]);

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleConvert = async () => {
    if (files.length === 0) {
      toast.error('Please upload at least one image');
      return;
    }

    setIsProcessing(true);
    setError(null);

    const formData = new FormData();
    files.forEach((file) => {
      formData.append('files', file);
    });
    formData.append('page_size', pageSize);
    formData.append('orientation', orientation);
    formData.append('margin', margin);
    formData.append('quality', quality);

    try {
      const response = await api.post('/pdf/images-to-pdf', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      setResult(response.data);
      toast.success('Images combined into PDF successfully!');
    } catch {
      setError('Conversion failed. Please try again.');
      toast.error('Failed to convert images to PDF');
    } finally {
      setIsProcessing(false);
    }
  };

  const reset = () => {
    setResult(null);
    setFiles([]);
    setError(null);
  };

  // Keyboard shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && files.length > 0 && !isProcessing && !result) {
        e.preventDefault();
        handleConvert();
      } else if (e.key === 'Escape' && files.length > 0 && !isProcessing) {
        reset();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const handleCopyLink = () => {
    if (!result?.download_url) return;
    const url = getDownloadUrlWithToken(result.download_url, result.filename || 'converted.pdf');
    navigator.clipboard.writeText(url);
    setIsCopied(true);
    toast.success('Download link copied!');
    setTimeout(() => setIsCopied(false), 2000);
  };

  const totalSizeBytes = files.reduce((acc, f) => acc + f.size, 0);

  return (
    <div className="min-h-screen pt-28 sm:pt-32 pb-20 px-4 sm:px-6 lg:px-8 relative z-10 text-slate-900">
      <div className="max-w-7xl mx-auto space-y-6">
        
        {/* Top Header Strip */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200/80">
          <div className="flex items-center gap-3">
            <BackToToolsButton defaultCategory="pdf" />
            <div className="h-5 w-px bg-slate-200 hidden sm:block" />
            <div className="flex items-center gap-2 text-xs font-mono text-slate-500">
              <span className="font-semibold text-slate-700">Images to PDF</span>
              <span>•</span>
              <span className="text-slate-400">Workbench Studio</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="hidden md:flex items-center gap-1.5 text-[11px] font-mono text-slate-500 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-lg">
              <span>Shortcuts:</span>
              <kbd className="bg-white px-1.5 py-0.5 rounded border border-slate-300 shadow-2xs font-semibold text-slate-700">Enter ↵</kbd>
              <span>Convert</span>
              <kbd className="bg-white px-1.5 py-0.5 rounded border border-slate-300 shadow-2xs font-semibold text-slate-700">Esc</kbd>
              <span>Reset</span>
            </div>

            <div className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-brand-50 text-brand-700 border border-brand-200 shadow-2xs">
              <Sparkles className="w-3.5 h-3.5 text-brand-600" />
              <span>Image Studio • Lossless PDF</span>
            </div>
          </div>
        </div>

        {/* Dynamic Studio Workbench: Centered Hero Dropzone when empty, or 2-Column Responsive Studio Workbench */}
        {files.length === 0 && !result ? (
          <div className="max-w-3xl mx-auto space-y-8 text-center pt-2">
            {/* Centered Tool Hero */}
            <div className="space-y-3">
              <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-brand-50 to-indigo-50 border border-brand-200/80 flex items-center justify-center text-3xl mx-auto shadow-md">
                <FileImage className="w-8 h-8 text-brand-600" />
              </div>
              <h1 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
                Images to PDF
              </h1>
              <p className="text-slate-600 text-sm sm:text-base max-w-xl mx-auto font-medium">
                Compile JPG, PNG, and WebP photos into a single high-resolution PDF document.
              </p>
            </div>

            {/* Centered Large Dropzone */}
            <div
              {...getRootProps()}
              id="file-drop-zone"
              className={`relative rounded-2xl sm:rounded-3xl border-2 border-dashed p-6 sm:p-10 md:p-14 text-center cursor-pointer transition-all duration-300 min-h-[280px] sm:min-h-[360px] flex flex-col items-center justify-center overflow-hidden bg-white shadow-xl ${
                isDragActive
                  ? 'border-brand-500 bg-brand-50/40 shadow-brand-500/20 scale-[1.01]'
                  : 'border-slate-300 hover:border-brand-500 hover:bg-slate-50/50'
              }`}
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
                {isDragActive ? 'Release Images to Load!' : 'Drag & Drop Photos to Compile into PDF'}
              </h2>
              <p className="text-slate-500 text-sm font-medium max-w-md mb-6">
                Select JPG, PNG, or WebP images to compile into a single high-resolution PDF
              </p>

              {/* Primary Browse Button */}
              <button
                type="button"
                className="btn-primary py-3 px-8 text-sm font-bold rounded-2xl shadow-md shadow-brand-500/20 mb-6 cursor-pointer pointer-events-none"
              >
                <Upload className="w-4 h-4 mr-2" />
                <span>Choose Images</span>
              </button>

              {/* Formats & Limit Footer */}
              <div className="flex flex-wrap items-center justify-center gap-1.5 max-w-lg">
                <span className="text-[11px] px-2.5 py-0.5 bg-slate-100 border border-slate-200 rounded-md font-mono text-slate-700 font-semibold uppercase shadow-2xs">
                  JPG
                </span>
                <span className="text-[11px] px-2.5 py-0.5 bg-slate-100 border border-slate-200 rounded-md font-mono text-slate-700 font-semibold uppercase shadow-2xs">
                  PNG
                </span>
                <span className="text-[11px] px-2.5 py-0.5 bg-slate-100 border border-slate-200 rounded-md font-mono text-slate-700 font-semibold uppercase shadow-2xs">
                  WEBP
                </span>
                <span className="text-[11px] px-2.5 py-0.5 bg-slate-100 border border-slate-200 rounded-md font-mono text-slate-700 font-semibold uppercase shadow-2xs">
                  Up to 20 Photos
                </span>
                <span className="text-xs text-slate-400 font-mono ml-2">Auto-Orientation • Lossless Quality</span>
              </div>

              <div className="mt-4 text-[11px] text-slate-400 font-medium">
                💡 Tip: You can also paste copied images directly with <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600 font-mono font-bold">Ctrl+V</kbd>
              </div>
            </div>
          </div>
        ) : (
          /* 2-Column Responsive Studio Workbench (Files Queued or Result Ready) */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            
            {/* LEFT COLUMN: Gallery & Image Canvas */}
            <div className="lg:col-span-6 xl:col-span-6 space-y-4">
              <input
                type="file"
                ref={addMoreRef}
                className="hidden"
                multiple
                accept="image/*"
                onChange={(e) => {
                  if (e.target.files) {
                    onDrop(Array.from(e.target.files));
                  }
                }}
              />

              {/* Active Image Gallery Grid */}
              <div className="space-y-4">
                <div className="rounded-2xl bg-white border border-slate-200/90 p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
                  <div>
                    <h4 className="text-slate-900 font-bold text-sm">
                      Photo Album ({files.length} Images)
                    </h4>
                    <p className="text-xs text-slate-500">
                      Images will be compiled into the PDF in the order shown.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => addMoreRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-brand-50 hover:bg-brand-100 text-brand-700 border border-brand-200 transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Photos</span>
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

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5 max-h-[520px] overflow-y-auto p-1">
                  {files.map((file, index) => {
                    const objectUrl = URL.createObjectURL(file);
                    return (
                      <div
                        key={`${file.name}-${index}`}
                        className="relative group rounded-2xl overflow-hidden border border-slate-200 bg-slate-50 shadow-xs aspect-[4/5] flex flex-col"
                      >
                        <img
                          src={objectUrl}
                          alt={file.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        
                        <div className="absolute top-2 left-2 w-6 h-6 rounded-full bg-slate-900/80 text-white font-mono text-[11px] font-bold flex items-center justify-center shadow">
                          {index + 1}
                        </div>

                        <button
                          type="button"
                          onClick={() => removeFile(index)}
                          className="absolute top-2 right-2 w-6 h-6 rounded-full bg-red-500/80 hover:bg-red-600 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow cursor-pointer"
                          title="Remove image"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>

                        <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-slate-900/80 to-transparent p-2 text-white">
                          <p className="text-[10px] font-medium truncate" title={file.name}>
                            {file.name}
                          </p>
                          <p className="text-[9px] text-slate-300 font-mono">
                            {(file.size / 1024).toFixed(0)} KB
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Parameters & Action Card */}
            <div className="lg:col-span-6 xl:col-span-6">
              <div className="sticky top-24 space-y-5">
                <div className="rounded-3xl bg-white border border-slate-200/90 shadow-xl p-6 sm:p-7 space-y-6">
                  
                  {/* Tool Identity Header */}
                  <div className="flex items-start gap-3.5 pb-4 border-b border-slate-100">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-brand-50 to-indigo-50 border border-brand-100 flex items-center justify-center text-2xl flex-shrink-0 shadow-2xs">
                      <FileImage className="w-6 h-6 text-brand-600" />
                    </div>
                    <div>
                      <h2 className="text-xl font-black text-slate-900 tracking-tight">Convert to PDF</h2>
                      <p className="text-slate-500 text-xs mt-0.5">Combine and structure multiple photos into a single PDF</p>
                    </div>
                  </div>

                  {/* Summary Pills */}
                  <div className="grid grid-cols-2 gap-2 text-center text-xs font-mono">
                    <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
                      <div className="text-slate-400 text-[10px] uppercase">Selected Photos</div>
                      <div className="text-slate-900 font-black text-base mt-0.5">
                        {files.length} {files.length === 1 ? 'Photo' : 'Photos'}
                      </div>
                    </div>
                    <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
                      <div className="text-slate-400 text-[10px] uppercase">Total Size</div>
                      <div className="text-brand-600 font-black text-base mt-0.5">
                        {(totalSizeBytes / 1024 / 1024).toFixed(2)} MB
                      </div>
                    </div>
                  </div>

                  {/* Controls / Options */}
                  <div className="space-y-4 pt-2">
                    <div>
                      <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-2">
                        Page Orientation
                      </label>
                      <div className="grid grid-cols-3 gap-2 text-xs">
                        {(['auto', 'portrait', 'landscape'] as const).map((o) => (
                          <button
                            key={o}
                            type="button"
                            onClick={() => setOrientation(o)}
                            className={`py-2 px-3 rounded-xl border font-semibold capitalize transition-all cursor-pointer ${
                              orientation === o
                                ? 'bg-brand-50 border-brand-500 text-brand-700 shadow-2xs'
                                : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            {o}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-2">
                        Page Size
                      </label>
                      <div className="grid grid-cols-3 gap-2 text-xs">
                        {(['a4', 'letter', 'fit'] as const).map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => setPageSize(s)}
                            className={`py-2 px-3 rounded-xl border font-semibold capitalize transition-all cursor-pointer ${
                              pageSize === s
                                ? 'bg-brand-50 border-brand-500 text-brand-700 shadow-2xs'
                                : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            {s === 'fit' ? 'Fit to Image' : s.toUpperCase()}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-2">
                        Margin
                      </label>
                      <div className="grid grid-cols-3 gap-2 text-xs">
                        {(['none', 'small', 'large'] as const).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setMargin(m)}
                            className={`py-2 px-3 rounded-xl border font-semibold capitalize transition-all cursor-pointer ${
                              margin === m
                                ? 'bg-brand-50 border-brand-500 text-brand-700 shadow-2xs'
                                : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-2">
                        Compression Quality
                      </label>
                      <div className="grid grid-cols-3 gap-2 text-xs">
                        {(['original', 'high', 'medium'] as const).map((q) => (
                          <button
                            key={q}
                            type="button"
                            onClick={() => setQuality(q)}
                            className={`py-2 px-3 rounded-xl border font-semibold capitalize transition-all cursor-pointer ${
                              quality === q
                                ? 'bg-brand-50 border-brand-500 text-brand-700 shadow-2xs'
                                : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            {q}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Error Notification */}
                  {error && (
                    <div className="rounded-2xl p-4 border border-red-200 bg-red-50 text-xs text-red-600 flex items-start gap-2">
                      <X className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  {/* Convert Action Button */}
                  {!result && (
                    <div className="pt-2">
                      <button
                        onClick={handleConvert}
                        disabled={files.length === 0 || isProcessing}
                        className={`w-full py-4 text-base font-black flex items-center justify-center gap-2 rounded-2xl shadow-lg transition-all ${
                          files.length === 0
                            ? 'bg-slate-100 border border-slate-200/90 text-slate-500 font-bold cursor-not-allowed shadow-2xs'
                            : 'btn-primary text-white shadow-brand-500/25 hover:shadow-brand-500/40 hover:scale-[1.01] cursor-pointer'
                        }`}
                      >
                        {isProcessing ? (
                          <>
                            <Loader2 className="w-5 h-5 animate-spin" />
                            <span>Compiling PDF Document...</span>
                          </>
                        ) : (
                          <>
                            <FileImage className={`w-5 h-5 ${files.length === 0 ? 'text-slate-400' : 'text-white'}`} />
                            <span>Convert to PDF</span>
                            <span className={`hidden sm:inline-block ml-auto text-[10px] uppercase font-mono px-2 py-0.5 rounded font-bold ${files.length === 0 ? 'bg-slate-200 text-slate-600' : 'bg-white/20 text-white'}`}>
                              Enter ↵
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {/* Result Card */}
                  {result && (
                    <div className="rounded-2xl p-5 border border-emerald-200 bg-emerald-50/70 space-y-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-600 border border-emerald-200 flex items-center justify-center">
                          <CheckCircle className="w-6 h-6" />
                        </div>
                        <div>
                          <h4 className="text-slate-900 font-black text-base">PDF Ready!</h4>
                          <p className="text-slate-500 text-xs font-mono">
                            {((result.size / 1024 / 1024).toFixed(2))} MB Compiled PDF
                          </p>
                        </div>
                      </div>

                      <a
                        id="download-images-pdf-btn"
                        href={getDownloadUrlWithToken(result.download_url, result.filename || 'converted.pdf')}
                        download={result.filename || 'converted.pdf'}
                        onClick={(e) => {
                          e.preventDefault();
                          downloadFile(result.download_url, result.filename || 'converted.pdf');
                        }}
                        className="btn-primary w-full py-3.5 text-sm font-bold flex items-center justify-center gap-2 rounded-xl shadow-md shadow-brand-500/25 cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                        <span>Download PDF</span>
                      </a>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={handleCopyLink}
                          className="flex-1 py-2 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-500" />}
                          <span>{isCopied ? 'Copied' : 'Copy Link'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={reset}
                          className="flex-1 py-2 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
                          <span>Convert More</span>
                        </button>
                      </div>
                    </div>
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

export default ImagesToPDFTool;
