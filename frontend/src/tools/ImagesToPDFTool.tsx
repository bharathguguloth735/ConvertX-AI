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

        {/* 2-Column Responsive Studio Workbench */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          
          {/* LEFT COLUMN: Gallery & Image Canvas */}
          <div className="lg:col-span-6 xl:col-span-6 space-y-4">
            
            {files.length > 0 && (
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
            )}

            {files.length === 0 ? (
              /* Empty Canvas */
              <div
                {...getRootProps()}
                className={`relative rounded-3xl border-2 border-dashed p-8 sm:p-10 text-center cursor-pointer transition-all duration-300 min-h-[420px] flex flex-col items-center justify-center overflow-hidden bg-white shadow-xl ${
                  isDragActive
                    ? 'border-brand-500 bg-brand-50/40 shadow-brand-500/20 scale-[1.01]'
                    : 'border-slate-300 hover:border-brand-500 hover:bg-slate-50/50'
                }`}
              >
                <input {...getInputProps()} />

                <div
                  className="absolute inset-0 opacity-20 pointer-events-none"
                  style={{
                    backgroundImage: 'radial-gradient(circle at 1px 1px, #6366f1 1px, transparent 0)',
                    backgroundSize: '24px 24px',
                  }}
                />

                <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-brand-50 via-indigo-50 to-white border border-brand-200 text-brand-600 flex items-center justify-center mx-auto mb-6 shadow-md">
                  <Upload className="w-10 h-10" />
                </div>

                <h3 className="text-xl sm:text-2xl font-black text-slate-900 mb-2 tracking-tight">
                  {isDragActive ? 'Release Images to Load!' : 'Drag & Drop Photos to Compile into PDF'}
                </h3>
                <p className="text-slate-500 text-sm font-medium max-w-md mb-6">
                  Select JPG, PNG, or WebP images to compile into a single high-resolution PDF
                </p>

                <button
                  type="button"
                  className="btn-primary py-3 px-8 text-sm font-bold rounded-2xl shadow-md shadow-brand-500/20 mb-6 cursor-pointer"
                >
                  <Upload className="w-4 h-4 mr-2" />
                  <span>Choose Images</span>
                </button>

                <div className="flex items-center gap-2 text-xs text-slate-400 font-mono">
                  <span>JPG, PNG, WebP</span>
                  <span>•</span>
                  <span>Up to 20 Photos</span>
                  <span>•</span>
                  <span>Auto-Orientation</span>
                </div>
              </div>
            ) : (
              /* Active Image Gallery Grid */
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
                        className="relative group bg-white rounded-2xl p-2.5 border border-slate-200/90 shadow-xs hover:border-brand-400 hover:shadow-md transition-all overflow-hidden flex flex-col"
                      >
                        <span className="absolute top-2 left-2 z-10 text-[10px] font-mono font-bold bg-slate-900/80 text-white px-1.5 py-0.5 rounded shadow">
                          #{index + 1}
                        </span>

                        <button
                          type="button"
                          onClick={() => removeFile(index)}
                          className="absolute top-2 right-2 z-10 w-6 h-6 bg-red-500 hover:bg-red-600 rounded-full flex items-center justify-center text-white opacity-0 group-hover:opacity-100 transition-opacity shadow-md cursor-pointer"
                          title="Remove image"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>

                        <div className="w-full h-28 bg-slate-50 rounded-xl overflow-hidden flex items-center justify-center mb-2 border border-slate-100">
                          <img
                            src={objectUrl}
                            alt="preview"
                            className="object-cover w-full h-full"
                          />
                        </div>

                        <p className="text-xs font-bold text-slate-800 truncate" title={file.name}>
                          {file.name}
                        </p>
                        <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                          {(file.size / 1024).toFixed(0)} KB
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* RIGHT COLUMN: Control Console */}
          <div className="lg:col-span-6 xl:col-span-6">
            <div className="sticky top-24 space-y-5">
              <div className="rounded-3xl bg-white border border-slate-200/90 shadow-xl p-6 sm:p-7 space-y-6">
                
                {/* Header */}
                <div className="flex items-start gap-3.5 pb-4 border-b border-slate-100">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-brand-50 to-indigo-50 border border-brand-100 flex items-center justify-center text-2xl flex-shrink-0 shadow-2xs">
                    🖼️
                  </div>
                  <div>
                    <h2 className="text-xl font-black text-slate-900 tracking-tight">Images to PDF</h2>
                    <p className="text-slate-500 text-xs mt-0.5">Convert and combine photos into a high-res PDF</p>
                  </div>
                </div>

                {/* Queue Summary */}
                <div className="grid grid-cols-2 gap-2 text-center text-xs font-mono">
                  <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
                    <div className="text-slate-400 text-[10px] uppercase">Photos</div>
                    <div className="text-slate-900 font-black text-base mt-0.5">
                      {files.length} {files.length === 1 ? 'Image' : 'Images'}
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
                    <div className="text-slate-400 text-[10px] uppercase">Combined Size</div>
                    <div className="text-brand-600 font-black text-base mt-0.5">
                      {(totalSizeBytes / 1024 / 1024).toFixed(2)} MB
                    </div>
                  </div>
                </div>

                {error && (
                  <div className="rounded-2xl p-4 border border-red-200 bg-red-50 text-xs text-red-600">
                    {error}
                  </div>
                )}

                {/* Action Button */}
                {!result && (
                  <div className="space-y-3 pt-1">
                    <button
                      id="convert-images-btn"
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
                          <span>Compiling into PDF...</span>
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
      </div>
    </div>
  );
};

export default ImagesToPDFTool;
