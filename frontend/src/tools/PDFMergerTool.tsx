import React, { useState, useCallback, useEffect, useRef } from 'react';
import { useDropzone } from 'react-dropzone';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import {
  Layers, CheckCircle, Download, Check, Copy, RefreshCw, ShieldCheck, Eye, ExternalLink
} from 'lucide-react';
import { uploadWithProgress, getUserFriendlyErrorMessage } from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import toast from 'react-hot-toast';
import { getDownloadUrlWithToken, downloadFile } from '@/utils/downloadHelper';
import { useCopyDownloadLink } from '@/hooks/useCopyDownloadLink';
import { mergePDFsLocally, downloadLocalPDF, inspectPDFLocally, LocalPDFResult } from '@/utils/clientPdfEngine';
import { savePdfGridHandoff } from '@/utils/pdfPageGrid';
import BackToToolsButton from '@/components/BackToToolsButton';
import { SeoHead } from '@/components/SeoHead';
import { ToolDropZone } from './common/ToolDropZone';
import { GuestModeBanner } from './common/GuestModeBanner';
import { buildFinalFilename } from './common/CustomOutputNameField';
import { PDFSequenceList, MergePresetType, PDFMergeControlDeck, PDFPreviewModal } from './pdf/components';
import { SubscriptionDownloadGate } from '@/components/SubscriptionDownloadGate';
import { useToolSubscriptionGate } from '@/hooks/useToolSubscriptionGate';
import { useToolKeyboardAndPaste } from '@/hooks/useToolKeyboardAndPaste';

type PreviewTarget = { kind: 'queue'; index: number } | { kind: 'merged' } | null;

const getFileFingerprint = (file: File) => `${file.name}:${file.size}:${file.lastModified}`;

export const PDFMergerTool: React.FC = () => {
  const { t } = useTranslation();
  const gate = useToolSubscriptionGate('pdf-merge', 'Merge PDF');
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [, setError] = useState<string | null>(null);
  const { isCopied, isCopyingLink, readyShareUrl, copyDownloadLink, resetCopyState } = useCopyDownloadLink();
  const [hideGuestBanner, setHideGuestBanner] = useState(false);
  const [mergePreset, setMergePreset] = useState<MergePresetType>('standard');
  const [customFilename, setCustomFilename] = useState('merged_document.pdf');
  const [previewTarget, setPreviewTarget] = useState<PreviewTarget>(null);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [previewPageCounts, setPreviewPageCounts] = useState<Record<string, number>>({});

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

  // Global Clipboard Paste (Ctrl+V) & Keyboard Shortcuts (Enter/Esc) handled cleanly below via shared hook

  // Scroll to Result Card at top when conversion completes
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

  useEffect(() => {
    const localUrl = result?.isLocal && typeof result.download_url === 'string' ? result.download_url : null;
    return () => {
      if (localUrl && localUrl.startsWith('blob:')) {
        URL.revokeObjectURL(localUrl);
      }
    };
  }, [result]);

  useEffect(() => {
    if (!previewTarget) {
      setPreviewBlobUrl(null);
      return;
    }

    if (previewTarget.kind === 'merged') {
      if (!result?.download_url) {
        setPreviewBlobUrl(null);
        return;
      }
      const url = result.isLocal
        ? String(result.download_url)
        : getDownloadUrlWithToken(
            String(result.download_url),
            String(result.filename || 'merged_document.pdf')
          );
      setPreviewBlobUrl(url);
      return;
    }

    const file = files[previewTarget.index];
    if (!file) {
      setPreviewTarget(null);
      setPreviewBlobUrl(null);
      return;
    }

    const url = URL.createObjectURL(file);
    setPreviewBlobUrl(url);

    return () => {
      URL.revokeObjectURL(url);
    };
  }, [previewTarget, files, result]);

  useEffect(() => {
    if (!previewTarget || previewTarget.kind !== 'queue') return;
    const file = files[previewTarget.index];
    if (!file) return;

    const fingerprint = getFileFingerprint(file);
    if (previewPageCounts[fingerprint] !== undefined) return;

    let cancelled = false;
    void inspectPDFLocally(file)
      .then((meta) => {
        if (!cancelled && meta.pageCount > 0) {
          setPreviewPageCounts((prev) =>
            prev[fingerprint] !== undefined ? prev : { ...prev, [fingerprint]: meta.pageCount }
          );
        }
      })
      .catch(() => {
        // Ignore page count errors on non-standard or mock PDFs
      });

    return () => {
      cancelled = true;
    };
  }, [previewTarget, files, previewPageCounts]);

  const openPdfInNewTab = useCallback(
    (source: File | 'merged') => {
      const handoffId = `grid_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

      if (source === 'merged') {
        if (!result?.download_url) return;
        const mergedFilename = buildFinalFilename(
          customFilename,
          String(result.filename || 'merged_document.pdf'),
          'pdf'
        );
        const downloadUrl = result.isLocal
          ? String(result.download_url)
          : getDownloadUrlWithToken(String(result.download_url), mergedFilename);

        const localMerged = result.localResult as LocalPDFResult | undefined;
        const mergedBlob = localMerged?.bytes
          ? new Blob([localMerged.bytes.buffer as ArrayBuffer], { type: 'application/pdf' })
          : undefined;

        void savePdfGridHandoff({
          id: handoffId,
          title: mergedFilename,
          badgeText: 'Merged Output',
          sizeBytes: typeof result.size === 'number' ? result.size : mergedBlob?.size,
          pageCount: typeof result.pages === 'number' ? result.pages : null,
          blob: mergedBlob,
          downloadUrl,
          createdAt: Date.now(),
        });
      } else {
        const fingerprint = getFileFingerprint(source);
        const queueIndex = files.indexOf(source);
        void savePdfGridHandoff({
          id: handoffId,
          title: source.name,
          badgeText: queueIndex >= 0 ? `PDF ${queueIndex + 1} of ${files.length}` : 'PDF Preview',
          sizeBytes: source.size,
          pageCount: previewPageCounts[fingerprint] ?? null,
          blob: source,
          createdAt: Date.now(),
        });
      }

      const gridUrl = `/tools/pdf/page-grid?id=${encodeURIComponent(handoffId)}`;
      const win = window.open(gridUrl, '_blank');
      if (win) {
        try {
          win.opener = null;
        } catch {
          // ignore cross-origin restrictions
        }
        win.focus();
      } else {
        toast('Popup blocked — use the in-app Open preview or allow popups.', { icon: 'ℹ️' });
      }
    },
    [result, customFilename, files, previewPageCounts]
  );

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
    setPreviewTarget((prev) => {
      if (!prev || prev.kind !== 'queue') return prev;
      if (prev.index === index) return null;
      if (prev.index > index) return { kind: 'queue', index: prev.index - 1 };
      return prev;
    });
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

    const finalName = buildFinalFilename(customFilename, 'merged_document.pdf', 'pdf');

    try {
      setUploadPercent(35);
      const localRes = await mergePDFsLocally(files);
      setUploadPercent(100);
      const namedLocalRes: LocalPDFResult = {
        ...localRes,
        filename: finalName,
      };
      const blob = new Blob([namedLocalRes.bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
      const blobUrl = URL.createObjectURL(blob);
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      setResult({
        filename: finalName,
        size: namedLocalRes.sizeBytes,
        pages: namedLocalRes.pageCount,
        download_url: blobUrl,
        isLocal: true,
        localResult: namedLocalRes,
      });
      // Automatically save the merged PDF only if tool download is unlocked for user's subscription
      if (!gate.isSubscriptionLocked) {
        downloadLocalPDF(namedLocalRes);
        toast.success('PDF merged and saved automatically!');
      } else {
        toast.success('PDF merged! Upgrade below to download your file.');
      }
    } catch (err: unknown) {
      try {
        const formData = new FormData();
        files.forEach((f) => formData.append('files', f));
        const { data } = await uploadWithProgress('/pdf/merge', formData, setUploadPercent);
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
        setResult(data);
        if (!gate.isSubscriptionLocked && data?.download_url) {
          downloadFile(String(data.download_url), finalName);
          toast.success('Merged & saved automatically!');
        } else {
          toast.success('PDF merged! Upgrade below to download your file.');
        }
        return;
      } catch {
        // ignore fallback error and surface original message
      }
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
    setPreviewTarget(null);
    resetCopyState();
  };

  useToolKeyboardAndPaste({
    acceptExtensions: ['pdf'],
    multiple: true,
    onPasteFiles: onDrop,
    pasteToastLabel: 'Merge PDF',
    unsupportedPasteMessage: 'Only PDF files can be pasted into Merge PDF.',
    onSubmit: () => handleProcess(),
    canSubmit: files.length >= 2 && !uploading && !result && !previewTarget,
    onEscape: () => {
      if (previewTarget !== null) {
        setPreviewTarget(null);
      } else {
        reset();
      }
    },
    canEscape: previewTarget !== null || (files.length > 0 && !uploading),
    allowEscapeInDialog: previewTarget !== null,
  });

  const handleCopyLink = () => {
    if (!result?.download_url) return;
    const dlName = buildFinalFilename(customFilename, String(result.filename || 'merged_document.pdf'), 'pdf');
    const localRes = result.localResult as LocalPDFResult | undefined;
    void copyDownloadLink({
      downloadUrl: String(result.download_url),
      filename: dlName,
      outputFileId: typeof result.output_file_id === 'string' ? result.output_file_id : undefined,
      localBytes: localRes?.bytes,
      mimeType: 'application/pdf',
    });
  };

  return (
    <div className="pt-[66px] sm:pt-[72px] pb-4 sm:pb-6 px-3 sm:px-6 lg:px-8 relative z-10 text-slate-900 dark:text-slate-100">
      <SeoHead toolId="pdf-merge" canonicalPath="/tools/pdf/merge" />
      <div className="max-w-7xl mx-auto space-y-2.5 sm:space-y-3">
        {/* Top Command Bar */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <BackToToolsButton
              defaultCategory="pdf"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white text-xs sm:text-sm font-semibold transition-all shadow-2xs border border-slate-200/80 dark:border-slate-700/80"
            />
            <div className="h-4 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block" />
            <div className="hidden sm:flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <span className="font-bold text-slate-800 dark:text-slate-200">{t('pdfMerger.title', 'Merge PDF')}</span>
              <span>•</span>
              <span className="text-slate-400 dark:text-slate-500">PDF Studio</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="hidden md:flex items-center gap-1.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-1 rounded-lg">
              <span>Shortcuts:</span>
              <kbd className="bg-white dark:bg-slate-700 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-600 shadow-2xs font-semibold text-slate-700 dark:text-slate-200">Enter ↵</kbd>
              <span>Merge</span>
              <kbd className="bg-white dark:bg-slate-700 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-600 shadow-2xs font-semibold text-slate-700 dark:text-slate-200">Esc</kbd>
              <span>Reset</span>
            </div>

            <div className="flex items-center gap-1.5 text-xs font-semibold px-2.5 sm:px-3 py-1.5 rounded-full bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-800 shadow-2xs whitespace-nowrap shrink-0">
              <Layers className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400 shrink-0" />
              <span className="hidden sm:inline">PDF Studio • Fast & Lossless</span>
              <span className="sm:hidden">PDF Studio</span>
            </div>
          </div>
        </div>

        {/* Slim Guest Banner */}
        {!isAuthenticated && !hideGuestBanner && (
          <GuestModeBanner
            onDismiss={() => setHideGuestBanner(true)}
            description={t('common.guestModeMergeDesc', 'Merged files are processed securely.')}
          />
        )}

        {files.length === 0 && !result ? (
          <ToolDropZone
            title={t('pdfMerger.title', 'Merge PDF Files')}
            description={t('pdfMerger.subtitle', 'Combine multiple PDF documents into a single unified document with lossless 64-bit engine.')}
            icon={<Layers className="w-6 h-6 text-brand-600" />}
            acceptedFormats={['PDF', 'Up to 20 files']}
            maxSizeMB={50}
            limitText={t('pdfMerger.limitText', 'Max 50MB each • Lossless Quality')}
            buttonText={t('pdfMerger.browseComputer', 'Browse From Computer')}
            workflowSteps={[
              { step: 1, title: t('toolDetails.step1Upload', 'Upload Documents'), desc: t('toolDetails.step1UploadDesc', 'Drop files or browse on left canvas') },
              { step: 2, title: t('pdfMerger.reorderStep', 'Reorder & Arrange'), desc: t('pdfMerger.reorderStepDesc', 'Sort sequence or choose merge preset') },
              { step: 3, title: t('toolDetails.step3Download', 'Instant Download'), desc: t('toolDetails.step3DownloadDesc', 'Export unified PDF with zero waiting') },
            ]}
            getRootProps={getRootProps}
            getInputProps={getInputProps}
            isDragActive={isDragActive}
          />
        ) : (
          /* 2-Column Responsive Studio Workbench (Files Loaded or Result Ready) */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            {/* LEFT COLUMN: Active Document Sequence Organizer */}
            <div className="min-w-0 lg:col-span-7 xl:col-span-7 space-y-4">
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

              {files.length > 0 && !result && (
                <PDFSequenceList
                  files={files}
                  onMoveFile={moveFile}
                  onRemoveFile={removeFile}
                  onPreviewFile={(index) => setPreviewTarget({ kind: 'queue', index })}
                  onOpenInNewTab={(index) => {
                    if (files[index]) openPdfInNewTab(files[index]);
                  }}
                  onClearAll={reset}
                  onTriggerAddMore={() => addMoreInputRef.current?.click()}
                />
              )}

              {/* Results Deck */}
              {result && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="space-y-4 pt-1"
                >
                  <div className="rounded-2xl p-5 border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/70 dark:bg-emerald-950/40 space-y-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-900/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-700 flex items-center justify-center">
                        <CheckCircle className="w-6 h-6" />
                      </div>
                      <div>
                        <h4 className="text-slate-900 dark:text-white font-black text-base">Merge Successful!</h4>
                        <p className="text-slate-500 dark:text-slate-400 text-xs font-mono">
                          {result.size ? `${((result.size as number) / 1024 / 1024).toFixed(2)} MB` : ''}
                          {result.pages ? ` • ${String(result.pages)} Pages Total` : ''}
                        </p>
                      </div>
                    </div>

                    {Boolean(result.isLocal) && (
                      <div className="flex items-center gap-2 text-[11px] text-emerald-800 dark:text-emerald-300 bg-emerald-100/80 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-3 py-2 rounded-xl">
                        <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span className="font-medium">100% Private — Processed instantly on your device with zero server upload.</span>
                      </div>
                    )}

                    {Boolean(result.download_url) && (() => {
                      const dlName = buildFinalFilename(customFilename, String(result.filename || 'merged_document.pdf'), 'pdf');
                      return (
                        <div className="space-y-2.5">
                          <SubscriptionDownloadGate gate={gate} actionLabel="downloading the merged PDF">
                            <div className="space-y-2.5">
                              <button
                                id="download-merged-pdf-btn"
                                type="button"
                                onClick={(e) => {
                                  e.preventDefault();
                                  if (result.isLocal && result.localResult) {
                                    downloadLocalPDF({
                                      ...(result.localResult as LocalPDFResult),
                                      filename: dlName,
                                    });
                                  } else {
                                    downloadFile(String(result.download_url), dlName);
                                  }
                                }}
                                className="btn-primary w-full py-3.5 text-sm font-bold flex items-center justify-center gap-2 rounded-xl shadow-md shadow-brand-500/25 cursor-pointer"
                              >
                                <Download className="w-4 h-4" />
                                <span>Download Merged PDF</span>
                              </button>

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setPreviewTarget({ kind: 'merged' })}
                                  className="flex-1 py-2.5 px-3 rounded-xl border border-brand-200 dark:border-brand-800 bg-brand-50/80 dark:bg-brand-950/50 hover:bg-brand-100 dark:hover:bg-brand-900/60 text-brand-700 dark:text-brand-300 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>Open Merged PDF</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openPdfInNewTab('merged')}
                                  className="py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                  title={t('pdfMerger.openInNewTab', 'Open in New Tab')}
                                >
                                  <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
                                  <span>New Tab</span>
                                </button>
                              </div>
                            </div>
                          </SubscriptionDownloadGate>
                        </div>
                      );
                    })()}

                    <div className="flex items-center gap-2 pt-1">
                      {Boolean(result.download_url) && !gate.isSubscriptionLocked && (
                        <button
                          type="button"
                          disabled={isCopyingLink}
                          onClick={handleCopyLink}
                          className="flex-1 py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                        >
                          {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-500" />}
                          <span>{isCopyingLink ? 'Preparing Link...' : isCopied ? 'Copied' : 'Copy Link'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={reset}
                        className="flex-1 py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
                        <span>Merge More</span>
                      </button>
                    </div>
                    {readyShareUrl && !gate.isSubscriptionLocked && (
                      <div className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                        <input
                          type="text"
                          readOnly
                          value={readyShareUrl}
                          onFocus={(e) => e.currentTarget.select()}
                          aria-label="Shareable download link"
                          className="flex-1 min-w-0 bg-transparent text-[11px] font-mono text-slate-700 dark:text-slate-200 focus:outline-none select-all"
                        />
                        <button
                          type="button"
                          onClick={handleCopyLink}
                          className="px-2.5 py-1 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                        >
                          {isCopied ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </div>

            {/* RIGHT COLUMN: Studio Control Console & Action Deck */}
            <div className="min-w-0 lg:col-span-5 xl:col-span-5">
              <div className="sticky top-24 space-y-5">
                <PDFMergeControlDeck
                  files={files}
                  preset={mergePreset}
                  onPresetChange={setMergePreset}
                  customFilename={customFilename}
                  onFilenameChange={setCustomFilename}
                  uploading={uploading}
                  uploadPercent={uploadPercent}
                  onProcess={handleProcess}
                  onReset={reset}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {(() => {
        if (!previewTarget) return null;

        if (previewTarget.kind === 'merged' && result) {
          const mergedName = buildFinalFilename(
            customFilename,
            String(result.filename || 'merged_document.pdf'),
            'pdf'
          );
          const localMerged = result.localResult as LocalPDFResult | undefined;
          const mergedBlob = localMerged?.bytes
            ? new Blob([localMerged.bytes.buffer as ArrayBuffer], { type: 'application/pdf' })
            : null;
          return (
            <PDFPreviewModal
              isOpen={true}
              title={mergedName}
              previewUrl={previewBlobUrl}
              file={mergedBlob}
              sizeBytes={typeof result.size === 'number' ? result.size : undefined}
              pageCount={typeof result.pages === 'number' ? result.pages : null}
              badgeText="Merged Output"
              onOpenInNewTab={() => openPdfInNewTab('merged')}
              onClose={() => setPreviewTarget(null)}
              openInNewTabLabel={t('pdfMerger.openInNewTab', 'Open in New Tab')}
            />
          );
        }

        if (previewTarget.kind === 'queue' && files[previewTarget.index]) {
          const activeFile = files[previewTarget.index];
          const fingerprint = getFileFingerprint(activeFile);
          return (
            <PDFPreviewModal
              isOpen={true}
              title={activeFile.name}
              previewUrl={previewBlobUrl}
              file={activeFile}
              sizeBytes={activeFile.size}
              pageCount={previewPageCounts[fingerprint] ?? null}
              badgeText={`PDF ${previewTarget.index + 1} of ${files.length}`}
              currentIndex={previewTarget.index}
              totalCount={files.length}
              onPrev={() =>
                setPreviewTarget((prev) =>
                  prev && prev.kind === 'queue'
                    ? { kind: 'queue', index: Math.max(0, prev.index - 1) }
                    : prev
                )
              }
              onNext={() =>
                setPreviewTarget((prev) =>
                  prev && prev.kind === 'queue'
                    ? { kind: 'queue', index: Math.min(files.length - 1, prev.index + 1) }
                    : prev
                )
              }
              onOpenInNewTab={() => openPdfInNewTab(activeFile)}
              onClose={() => setPreviewTarget(null)}
              openInNewTabLabel={t('pdfMerger.openInNewTab', 'Open in New Tab')}
            />
          );
        }

        return null;
      })()}
    </div>
  );
};

export default PDFMergerTool;
