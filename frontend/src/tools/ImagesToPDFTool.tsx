import React, { useState, useCallback, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useDropzone } from 'react-dropzone';
import {
  FileImage, Download, Loader2, X, Plus,
  Lock, CheckCircle, RefreshCw, Copy, Check, Eye, ExternalLink, ChevronLeft, ChevronRight
} from 'lucide-react';
import api from '@/api/client';
import toast from 'react-hot-toast';
import { getDownloadUrlWithToken, getOpenUrlWithToken, downloadFile } from '@/utils/downloadHelper';
import { useCopyDownloadLink } from '@/hooks/useCopyDownloadLink';
import BackToToolsButton from '@/components/BackToToolsButton';
import { ToolDropZone } from './common/ToolDropZone';
import { GuestModeBanner } from './common/GuestModeBanner';
import { CustomOutputNameField, buildFinalFilename } from './common/CustomOutputNameField';
import { SubscriptionDownloadGate } from '@/components/SubscriptionDownloadGate';
import { useToolSubscriptionGate } from '@/hooks/useToolSubscriptionGate';
import { useToolKeyboardAndPaste } from '@/hooks/useToolKeyboardAndPaste';

function getPagePreviewSpec(
  pageSize: 'fit' | 'a4' | 'letter',
  orientation: 'auto' | 'portrait' | 'landscape',
  margin: 'none' | 'small' | 'large',
  dim?: { width: number; height: number }
) {
  const imgW = dim?.width || 400;
  const imgH = dim?.height || 500;
  const marginPercent = margin === 'large' ? 10 : margin === 'small' ? 5 : 0;

  let pageW: number;
  let pageH: number;
  let resolvedOrientation: 'portrait' | 'landscape';

  if (pageSize === 'a4' || pageSize === 'letter') {
    const [shortSide, longSide] = pageSize === 'a4' ? [595.28, 841.89] : [612, 792];
    if (orientation === 'portrait') {
      pageW = shortSide;
      pageH = longSide;
      resolvedOrientation = 'portrait';
    } else if (orientation === 'landscape') {
      pageW = longSide;
      pageH = shortSide;
      resolvedOrientation = 'landscape';
    } else {
      const isWide = imgW > imgH;
      pageW = isWide ? longSide : shortSide;
      pageH = isWide ? shortSide : longSide;
      resolvedOrientation = isWide ? 'landscape' : 'portrait';
    }
  } else {
    let cw = Math.max(1, imgW);
    let ch = Math.max(1, imgH);
    if (orientation === 'portrait' && cw > ch) {
      ch = cw * (841.89 / 595.28);
    } else if (orientation === 'landscape' && ch > cw) {
      cw = ch * (841.89 / 595.28);
    }
    const mFactor = margin === 'large' ? 0.22 : margin === 'small' ? 0.1 : 0;
    pageW = cw * (1 + mFactor);
    pageH = ch * (1 + mFactor);
    resolvedOrientation = pageW > pageH ? 'landscape' : 'portrait';
  }

  const sizeLabel = pageSize === 'fit' ? 'Fit' : pageSize.toUpperCase();
  const orientLabel =
    orientation === 'auto'
      ? `Auto · ${resolvedOrientation === 'portrait' ? 'Portrait' : 'Landscape'}`
      : resolvedOrientation === 'portrait'
        ? 'Portrait'
        : 'Landscape';
  const marginLabel =
    margin === 'none' ? 'No Margin' : margin === 'small' ? 'Small Margin' : 'Large Margin';

  return {
    aspectRatio: `${pageW.toFixed(2)} / ${pageH.toFixed(2)}`,
    resolvedOrientation,
    marginPercent,
    sizeLabel,
    orientLabel,
    marginLabel,
  };
}

export const ImagesToPDFTool: React.FC = () => {
  const { t } = useTranslation();
  const gate = useToolSubscriptionGate('convert-images-to-pdf', 'Images to PDF');
  const [files, setFiles] = useState<File[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [result, setResult] = useState<{ download_url: string; filename: string; size: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { isCopied, isCopyingLink, readyShareUrl, copyDownloadLink, resetCopyState } = useCopyDownloadLink();
  const addMoreRef = useRef<HTMLInputElement>(null);

  // Settings
  const [pageSize, setPageSize] = useState<'fit' | 'a4' | 'letter'>('a4');
  const [orientation, setOrientation] = useState<'auto' | 'portrait' | 'landscape'>('auto');
  const [margin, setMargin] = useState<'none' | 'small' | 'large'>('small');
  const [quality, setQuality] = useState<'original' | 'high' | 'medium'>('high');
  const [customFilename, setCustomFilename] = useState<string>('images_document.pdf');
  const [, setDimsVersion] = useState(0);

  const urlMapRef = useRef<Map<File, string>>(new Map());
  const dimsMapRef = useRef<Map<File, { width: number; height: number }>>(new Map());

  // Maintain leak-free object URLs for queued image previews
  useEffect(() => {
    const activeSet = new Set(files);
    for (const [f, url] of Array.from(urlMapRef.current.entries())) {
      if (!activeSet.has(f)) {
        URL.revokeObjectURL(url);
        urlMapRef.current.delete(f);
        dimsMapRef.current.delete(f);
      }
    }
    for (const f of files) {
      if (!urlMapRef.current.has(f)) {
        urlMapRef.current.set(f, URL.createObjectURL(f));
      }
    }
  }, [files]);

  useEffect(() => {
    const mapSnapshot = urlMapRef.current;
    return () => {
      for (const url of mapSnapshot.values()) {
        URL.revokeObjectURL(url);
      }
      mapSnapshot.clear();
    };
  }, []);

  const getObjectUrl = (file: File) => {
    let url = urlMapRef.current.get(file);
    if (!url) {
      url = URL.createObjectURL(file);
      urlMapRef.current.set(file, url);
    }
    return url;
  };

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

  // Global Clipboard Paste (Ctrl+V) & Keyboard Shortcuts configured cleanly via shared hook

  // Scroll to Result Card at top when conversion completes, preventing footer clamping
  useEffect(() => {
    if (result) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      if (document.documentElement) document.documentElement.scrollTop = 0;
      if (document.body) document.body.scrollTop = 0;

      const timer = setTimeout(() => {
        window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [result]);

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const moveFile = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= files.length) return;
    setFiles((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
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
    const finalOutputName = buildFinalFilename(customFilename, 'images_document.pdf', 'pdf');
    formData.append('custom_filename', finalOutputName);

    try {
      const response = await api.post('/pdf/images-to-pdf', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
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
    resetCopyState();
  };

  useToolKeyboardAndPaste({
    acceptExtensions: ['image/*'],
    multiple: true,
    onPasteFiles: onDrop,
    pasteToastLabel: 'Images to PDF',
    unsupportedPasteMessage: 'Only image files (JPG, PNG, WebP) can be pasted here.',
    onSubmit: () => handleConvert(),
    canSubmit: files.length > 0 && !isProcessing && !result,
    onEscape: () => reset(),
    canEscape: files.length > 0 && !isProcessing,
  });

  const handleCopyLink = () => {
    if (!result?.download_url) return;
    const dlName = buildFinalFilename(customFilename, result.filename || 'images_document.pdf', 'pdf');
    void copyDownloadLink({
      downloadUrl: result.download_url,
      filename: dlName,
    });
  };

  const totalSizeBytes = files.reduce((acc, f) => acc + f.size, 0);

  return (
    <div className="pt-[66px] sm:pt-[72px] pb-4 sm:pb-6 px-3 sm:px-6 lg:px-8 relative z-10 text-slate-900 dark:text-slate-100">
      <div className="max-w-7xl mx-auto space-y-2.5 sm:space-y-3">

        {/* Top Header Strip */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <BackToToolsButton
              defaultCategory="pdf"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white text-xs sm:text-sm font-semibold transition-all shadow-2xs border border-slate-200/80 dark:border-slate-700/80"
            />
            <div className="h-4 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block" />
            <div className="hidden sm:flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <span className="font-bold text-slate-800 dark:text-slate-200">Images to PDF</span>
              <span>•</span>
              <span className="text-slate-400 dark:text-slate-500">PDF Studio</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="hidden md:flex items-center gap-1.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-1 rounded-lg">
              <span>Shortcuts:</span>
              <kbd className="bg-white dark:bg-slate-700 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-600 shadow-2xs font-semibold text-slate-700 dark:text-slate-200">Enter ↵</kbd>
              <span>Convert</span>
              <kbd className="bg-white dark:bg-slate-700 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-600 shadow-2xs font-semibold text-slate-700 dark:text-slate-200">Esc</kbd>
              <span>Reset</span>
            </div>

            <div className="flex items-center gap-1.5 text-xs font-semibold px-2.5 sm:px-3 py-1.5 rounded-full bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-800 shadow-2xs whitespace-nowrap shrink-0">
              <FileImage className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400 shrink-0" />
              <span className="hidden sm:inline">{t('toolDetails.imageStudioLossless', 'Image Studio • Lossless PDF')}</span>
              <span className="sm:hidden">{t('categories.image', 'Image Studio')}</span>
            </div>
          </div>
        </div>

        <GuestModeBanner className="mb-3.5 sm:mb-4" />

        {/* Dynamic Studio Workbench: Centered Hero Dropzone when empty, or 2-Column Responsive Studio Workbench */}
        {files.length === 0 && !result ? (
          <ToolDropZone
            title={t('landing.imgToPdf', 'Images to PDF Converter')}
            description={t('toolDetails.selectImagesSubtitle', 'Compile JPG, PNG, and WebP photos into a single high-resolution PDF document.')}
            icon={<FileImage className="w-8 h-8 text-brand-600" />}
            heading={t('toolDetails.dragDropPhotos', 'Drag & Drop Photos to Compile into PDF')}
            dragActiveHeading={t('toolDetails.releaseImages', 'Release Images to Load!')}
            subtitle={t('toolDetails.selectImagesSubtitle', 'Select JPG, PNG, or WebP images to compile into a single high-resolution PDF')}
            buttonText={t('toolDetails.chooseImages', 'Choose Images')}
            acceptedFormats={['JPG', 'PNG', 'WEBP', t('toolDetails.upTo20Photos', 'Up to 20 Photos')]}
            limitText={t('toolDetails.autoOrientationLossless', 'Auto-Orientation • Lossless Quality')}
            getRootProps={getRootProps}
            getInputProps={getInputProps}
            isDragActive={isDragActive}
          />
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
                      {t('toolDetails.photoAlbum', 'Photo Album')} ({files.length} {files.length === 1 ? t('toolDetails.imageSingular', 'Image') : t('toolDetails.imagesPlural', 'Images')})
                    </h4>
                    <p className="text-xs text-slate-500">
                      {t('toolDetails.photosOrderDesc', 'Images will be compiled into the PDF in the order shown.')}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => addMoreRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-brand-50 hover:bg-brand-100 text-brand-700 border border-brand-200 transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t('toolDetails.addPhotos', 'Add Photos')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={reset}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>{t('pdfMerger.clearAll', 'Clear All')}</span>
                    </button>
                  </div>
                </div>

                {/* Live PDF Layout Preview Banner (reacts to right-hand settings) */}
                <div
                  data-testid="pdf-layout-preview-summary"
                  className="rounded-2xl bg-brand-50/75 dark:bg-brand-950/35 border border-brand-200/80 dark:border-brand-800/80 px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 shadow-2xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Eye className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0" />
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      This is your PDF preview based on selected settings
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold font-mono">
                    <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-700">
                      {pageSize === 'fit' ? 'Fit to Image' : pageSize.toUpperCase()}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 capitalize">
                      {orientation}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 capitalize">
                      {margin === 'none' ? 'No Margin' : `${margin} Margin`}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 capitalize">
                      {quality} Quality
                    </span>
                  </div>
                </div>

                {/* Reactive PDF Page Sheets */}
                <div
                  data-testid="pdf-preview-gallery"
                  className={
                    files.length === 1
                      ? 'grid grid-cols-1 max-w-md mx-auto gap-4'
                      : 'grid grid-cols-1 sm:grid-cols-2 gap-4 max-h-[580px] overflow-y-auto p-1'
                  }
                >
                  {files.map((file, index) => {
                    const objectUrl = getObjectUrl(file);
                    const dim = dimsMapRef.current.get(file);
                    const spec = getPagePreviewSpec(pageSize, orientation, margin, dim);
                    const maxSheetPx = files.length === 1 ? '300px' : '250px';

                    return (
                      <div
                        key={`${file.name}-${index}`}
                        className="rounded-2xl border border-slate-200/90 dark:border-slate-700 bg-slate-100/90 dark:bg-slate-800/70 p-3.5 shadow-xs flex flex-col gap-3 transition-all"
                      >
                        {/* Sheet Meta Header */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="px-2 py-0.5 rounded-full bg-slate-900 dark:bg-slate-700 text-white font-mono text-[10px] font-bold shrink-0">
                              Page {index + 1}
                            </span>
                            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 truncate">
                              {spec.sizeLabel} · {spec.orientLabel} · {spec.marginLabel}
                            </span>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {files.length > 1 && (
                              <>
                                <button
                                  type="button"
                                  disabled={index === 0}
                                  onClick={() => moveFile(index, index - 1)}
                                  className="p-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 disabled:opacity-30 cursor-pointer"
                                  title="Move earlier"
                                >
                                  <ChevronLeft className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={index === files.length - 1}
                                  onClick={() => moveFile(index, index + 1)}
                                  className="p-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 disabled:opacity-30 cursor-pointer"
                                  title="Move later"
                                >
                                  <ChevronRight className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => removeFile(index)}
                              aria-label={`Remove ${file.name}`}
                              className="p-1 rounded-lg bg-red-50 hover:bg-red-100 border border-red-200 text-red-600 transition-colors cursor-pointer"
                              title="Remove image"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Simulated PDF Paper Sheet */}
                        <div className="flex-1 min-h-[220px] flex items-center justify-center py-1">
                          <div
                            data-testid={`pdf-sheet-preview-${index}`}
                            className="bg-white shadow-md border border-slate-300/90 rounded-[3px] overflow-hidden transition-all duration-300 flex items-center justify-center relative"
                            style={{
                              aspectRatio: spec.aspectRatio,
                              width: spec.resolvedOrientation === 'landscape' ? '100%' : 'auto',
                              height: spec.resolvedOrientation === 'portrait' ? maxSheetPx : 'auto',
                              maxWidth: '100%',
                              maxHeight: maxSheetPx,
                              padding: `${spec.marginPercent}%`,
                            }}
                          >
                            <div
                              data-testid={`pdf-margin-guide-${index}`}
                              className={`w-full h-full flex items-center justify-center overflow-hidden transition-all duration-300 ${margin !== 'none'
                                ? 'border border-dashed border-brand-400/80 bg-brand-50/10'
                                : ''
                                }`}
                            >
                              <img
                                src={objectUrl}
                                alt={file.name}
                                onLoad={(e) => {
                                  const img = e.currentTarget;
                                  if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                                    const existing = dimsMapRef.current.get(file);
                                    if (
                                      !existing ||
                                      existing.width !== img.naturalWidth ||
                                      existing.height !== img.naturalHeight
                                    ) {
                                      dimsMapRef.current.set(file, {
                                        width: img.naturalWidth,
                                        height: img.naturalHeight,
                                      });
                                      setDimsVersion((v) => v + 1);
                                    }
                                  }
                                }}
                                className="w-full h-full object-contain"
                              />
                            </div>
                          </div>
                        </div>

                        {/* Clean Non-Overlapping File Info Footer */}
                        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/80 dark:border-slate-700/80 text-xs">
                          <span className="font-semibold text-slate-800 dark:text-slate-100 truncate" title={file.name}>
                            {file.name}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono shrink-0">
                            {(file.size / 1024).toFixed(0)} KB
                            {dim ? ` · ${dim.width}×${dim.height}` : ''}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Parameters & Action Card */}
            <div className="lg:col-span-6 xl:col-span-6">
              <div className="sticky top-24 space-y-4">
                <div className="rounded-3xl bg-white border border-slate-200/90 shadow-xl p-4 sm:p-5 space-y-3.5">

                  {/* Tool Identity Header */}
                  <div className="flex items-start gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-brand-50 to-indigo-50 border border-brand-100 flex items-center justify-center text-2xl flex-shrink-0 shadow-2xs">
                      <FileImage className="w-6 h-6 text-brand-600" />
                    </div>
                    <div>
                      <h2 className="text-xl font-black text-slate-900 tracking-tight">{t('common.convertToPdf', 'Convert to PDF')}</h2>
                      <p className="text-slate-500 text-xs mt-0.5">{t('toolDetails.selectImagesSubtitle', 'Combine and structure multiple photos into a single PDF')}</p>
                    </div>
                  </div>

                  {/* Summary Pills */}
                  <div className="grid grid-cols-2 gap-2 text-center text-xs font-mono">
                    <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
                      <div className="text-slate-400 text-[10px] uppercase">{t('toolDetails.photoAlbum', 'Selected Photos')}</div>
                      <div className="text-slate-900 font-black text-base mt-0.5">
                        {files.length} {files.length === 1 ? t('toolDetails.imageSingular', 'Photo') : t('toolDetails.imagesPlural', 'Photos')}
                      </div>
                    </div>
                    <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
                      <div className="text-slate-400 text-[10px] uppercase">{t('pdfMerger.combinedSize', 'Total Size')}</div>
                      <div className="text-brand-600 font-black text-base mt-0.5">
                        {(totalSizeBytes / 1024 / 1024).toFixed(2)} MB
                      </div>
                    </div>
                  </div>

                  {/* Controls / Options */}
                  <div className="space-y-4 pt-2">
                    <div>
                      <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-2">
                        {t('toolDetails.pageOrientation', 'Page Orientation')}
                      </label>
                      <div className="grid grid-cols-3 gap-2 text-xs">
                        {(['auto', 'portrait', 'landscape'] as const).map((o) => (
                          <button
                            key={o}
                            type="button"
                            onClick={() => setOrientation(o)}
                            className={`py-2 px-3 rounded-xl border font-semibold capitalize transition-all cursor-pointer ${orientation === o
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
                        {t('toolDetails.pageSize', 'Page Size')}
                      </label>
                      <div className="grid grid-cols-3 gap-2 text-xs">
                        {(['a4', 'letter', 'fit'] as const).map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => setPageSize(s)}
                            className={`py-2 px-3 rounded-xl border font-semibold capitalize transition-all cursor-pointer ${pageSize === s
                              ? 'bg-brand-50 border-brand-500 text-brand-700 shadow-2xs'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                              }`}
                          >
                            {s === 'fit' ? t('toolDetails.fitToImage', 'Fit to Image') : s.toUpperCase()}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-2">
                        {t('toolDetails.margin', 'Margin')}
                      </label>
                      <div className="grid grid-cols-3 gap-2 text-xs">
                        {(['none', 'small', 'large'] as const).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setMargin(m)}
                            className={`py-2 px-3 rounded-xl border font-semibold capitalize transition-all cursor-pointer ${margin === m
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
                        {t('toolDetails.compressionQuality', 'Compression Quality')}
                      </label>
                      <div className="grid grid-cols-3 gap-2 text-xs">
                        {(['original', 'high', 'medium'] as const).map((q) => (
                          <button
                            key={q}
                            type="button"
                            onClick={() => setQuality(q)}
                            className={`py-2 px-3 rounded-xl border font-semibold capitalize transition-all cursor-pointer ${quality === q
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

                  {/* Custom Output Name */}
                  {!result && (
                    <CustomOutputNameField
                      value={customFilename}
                      onChange={setCustomFilename}
                      extension="pdf"
                      defaultName="images_document.pdf"
                      placeholder="images_document.pdf"
                      onResetDefault={() => setCustomFilename('images_document.pdf')}
                    />
                  )}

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
                        className={`w-full px-5 py-3.5 sm:py-4 text-base font-black flex items-center justify-center gap-3 rounded-2xl shadow-lg transition-all overflow-hidden ${files.length === 0
                          ? 'bg-slate-100 border border-slate-200/90 text-slate-500 font-bold cursor-not-allowed shadow-2xs'
                          : 'btn-primary text-white shadow-brand-500/25 hover:shadow-brand-500/40 hover:scale-[1.01] cursor-pointer'
                          }`}
                      >
                        {isProcessing ? (
                          <>
                            <Loader2 className="w-5 h-5 animate-spin shrink-0" />
                            <span>{t('toolDetails.compilingPdf', 'Compiling PDF Document...')}</span>
                          </>
                        ) : (
                          <>
                            <span className="inline-flex items-center gap-2.5 min-w-0">
                              <FileImage className={`w-5 h-5 shrink-0 ${files.length === 0 ? 'text-slate-400' : 'text-white'}`} />
                              <span className="truncate">{t('common.convertToPdf', 'Convert to PDF')}</span>
                            </span>
                            <span className={`hidden sm:inline-flex items-center shrink-0 ml-auto text-[10px] uppercase font-mono px-2.5 py-1 rounded-lg font-bold ${files.length === 0 ? 'bg-slate-200 text-slate-600' : 'bg-white/20 text-white border border-white/15'}`}>
                              Enter ↵
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {/* Result Card */}
                  {result && (() => {
                    const dlName = buildFinalFilename(customFilename, result.filename || 'images_document.pdf', 'pdf');
                    return (
                      <div className="rounded-2xl p-5 border border-emerald-200 bg-emerald-50/70 space-y-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-600 border border-emerald-200 flex items-center justify-center">
                            <CheckCircle className="w-6 h-6" />
                          </div>
                          <div>
                            <h4 className="text-slate-900 font-black text-base">{t('toolDetails.pdfReady', 'PDF Ready!')}</h4>
                            <p className="text-slate-500 text-xs font-mono truncate" title={dlName}>
                              {dlName} • {((result.size / 1024 / 1024).toFixed(2))} MB
                            </p>
                          </div>
                        </div>

                        <SubscriptionDownloadGate gate={gate} actionLabel="downloading this compiled PDF">
                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                            <a
                              id="download-images-pdf-btn"
                              href={getDownloadUrlWithToken(result.download_url, dlName)}
                              download={dlName}
                              onClick={(e) => {
                                e.preventDefault();
                                downloadFile(result.download_url, dlName);
                              }}
                              className="btn-primary flex-1 py-3.5 text-sm font-bold flex items-center justify-center gap-2 rounded-xl shadow-md shadow-brand-500/25 cursor-pointer"
                            >
                              <Download className="w-4 h-4" />
                              <span>{t('common.downloadPdf', 'Download PDF')}</span>
                            </a>
                            <a
                              href={getOpenUrlWithToken(result.download_url, dlName)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="py-3.5 px-4 rounded-xl border border-brand-200 bg-brand-50 hover:bg-brand-100 text-brand-700 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                              title="Open compiled PDF in a new browser tab"
                            >
                              <ExternalLink className="w-4 h-4" />
                              <span>Open PDF</span>
                            </a>
                          </div>
                        </SubscriptionDownloadGate>

                        <div className="flex items-center gap-2 pt-1">
                          {!gate.isSubscriptionLocked && (
                            <button
                              type="button"
                              disabled={isCopyingLink}
                              onClick={handleCopyLink}
                              className="flex-1 py-2 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                            >
                              {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-500" />}
                              <span>
                                {isCopyingLink
                                  ? t('common.preparingLink', 'Preparing Link...')
                                  : isCopied
                                    ? t('common.copied', 'Copied')
                                    : t('common.copyLink', 'Copy Link')}
                              </span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={reset}
                            className="flex-1 py-2 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
                            <span>{t('common.convertMore', 'Convert More')}</span>
                          </button>
                        </div>

                        {readyShareUrl && !gate.isSubscriptionLocked && (
                          <div className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 border border-slate-200">
                            <input
                              type="text"
                              readOnly
                              value={readyShareUrl}
                              onFocus={(e) => e.currentTarget.select()}
                              aria-label="Shareable download link"
                              className="flex-1 min-w-0 bg-transparent text-[11px] font-mono text-slate-700 focus:outline-none select-all"
                            />
                            <button
                              type="button"
                              onClick={handleCopyLink}
                              className="px-2.5 py-1 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                            >
                              {isCopied ? t('common.copied', 'Copied') : t('common.copy', 'Copy')}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Security Footer */}
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400 font-mono">
                    <span className="flex items-center gap-1">
                      <Lock className="w-3 h-3" />
                      <span>{t('toolDetails.ssl256Encrypted', '256-bit SSL Encrypted')}</span>
                    </span>
                    <span>{t('toolDetails.zeroRetentionPolicy', 'Zero-Retention Policy')}</span>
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
