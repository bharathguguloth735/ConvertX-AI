import React, { useState, useCallback, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useDropzone } from 'react-dropzone';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X, Video, CheckCircle, Download, RefreshCw,
  Loader2, ArrowUp, ArrowDown, Plus, Sliders,
  Eye, ExternalLink, ChevronLeft, ChevronRight
} from 'lucide-react';
import { uploadWithProgress } from '@/api/client';
import toast from 'react-hot-toast';
import { getDownloadUrlWithToken } from '@/utils/downloadHelper';
import { BackToToolsButton } from '@/components/BackToToolsButton';
import { ToolDropZone } from '../common/ToolDropZone';
import { GuestModeBanner } from '../common/GuestModeBanner';
import { CustomOutputNameField, buildFinalFilename } from '../common/CustomOutputNameField';
import { SubscriptionDownloadGate } from '@/components/SubscriptionDownloadGate';
import { useToolSubscriptionGate } from '@/hooks/useToolSubscriptionGate';
import { useToolKeyboardAndPaste } from '@/hooks/useToolKeyboardAndPaste';

interface MergeResult {
  output_file_id: string;
  filename: string;
  download_url: string;
}

type VideoPreviewTarget = { kind: 'queue'; index: number } | { kind: 'merged' } | null;

export const VideoMergerTool: React.FC = () => {
  const gate = useToolSubscriptionGate('video-merge', 'Video Merger');
  const [files, setFiles] = useState<File[]>([]);
  const [outputFormat, setOutputFormat] = useState('mp4');
  const [customFilename, setCustomFilename] = useState('merged_video.mp4');
  const [uploading, setUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [result, setResult] = useState<MergeResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewTarget, setPreviewTarget] = useState<VideoPreviewTarget>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!previewTarget) {
      setPreviewUrl(null);
      return;
    }

    if (previewTarget.kind === 'merged') {
      if (!result?.download_url) {
        setPreviewUrl(null);
        return;
      }
      const mergedName = buildFinalFilename(
        customFilename,
        result.filename || `merged_video.${outputFormat}`,
        outputFormat
      );
      setPreviewUrl(getDownloadUrlWithToken(result.download_url, mergedName));
      return;
    }

    const activeClip = files[previewTarget.index];
    if (!activeClip) {
      setPreviewTarget(null);
      setPreviewUrl(null);
      return;
    }

    if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      setPreviewUrl(null);
      return;
    }

    const objectUrl = URL.createObjectURL(activeClip);
    setPreviewUrl(objectUrl);

    return () => {
      if (typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [previewTarget, files, result, customFilename, outputFormat]);

  useEffect(() => {
    if (!previewTarget || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [previewTarget]);

  const openVideoInNewTab = useCallback(
    (source: File | 'merged') => {
      let targetUrl = '';
      let isEphemeralBlob = false;

      if (source === 'merged') {
        if (!result?.download_url) return;
        const mergedName = buildFinalFilename(
          customFilename,
          result.filename || `merged_video.${outputFormat}`,
          outputFormat
        );
        targetUrl = getDownloadUrlWithToken(result.download_url, mergedName);
      } else {
        if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return;
        targetUrl = URL.createObjectURL(source);
        isEphemeralBlob = true;
      }

      const win = window.open(targetUrl, '_blank');
      if (win) {
        try {
          win.opener = null;
        } catch {
          // ignore cross-origin restrictions
        }
        win.focus();
        if (isEphemeralBlob && typeof URL.revokeObjectURL === 'function') {
          window.setTimeout(() => URL.revokeObjectURL(targetUrl), 60_000);
        }
      } else {
        if (isEphemeralBlob && typeof URL.revokeObjectURL === 'function') {
          URL.revokeObjectURL(targetUrl);
        }
        toast('Popup blocked — use the in-app Open preview or allow popups.', { icon: 'ℹ️' });
      }
    },
    [result, customFilename, outputFormat]
  );

  const onDrop = useCallback((accepted: File[]) => {
    const validFiles = accepted.filter(f => f.size <= 200 * 1024 * 1024);
    if (validFiles.length < accepted.length) {
      toast.error('Some videos were ignored because they exceed 200MB');
    }
    if (files.length + validFiles.length > 10) {
      toast.error('Maximum 10 video clips allowed');
      return;
    }
    setFiles(prev => [...prev, ...validFiles]);
    setResult(null);
    setError(null);
  }, [files]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'video/*': ['.mp4', '.mov', '.avi', '.mkv', '.webm']
    },
    multiple: true,
  });

  // Global Ctrl+V paste and keyboard shortcuts handled via shared useToolKeyboardAndPaste hook below

  const removeFile = (index: number) => {
    setFiles(prev => prev.filter((_, i) => i !== index));
    setPreviewTarget((prev) => {
      if (!prev || prev.kind !== 'queue') return prev;
      if (prev.index === index) return null;
      if (prev.index > index) return { kind: 'queue', index: prev.index - 1 };
      return prev;
    });
  };

  const moveFile = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= files.length) return;
    setFiles(prev => {
      const updated = [...prev];
      const [item] = updated.splice(fromIndex, 1);
      updated.splice(toIndex, 0, item);
      return updated;
    });
  };

  const handleProcess = async () => {
    if (files.length < 2) {
      toast.error('Please upload at least 2 video clips to merge');
      return;
    }

    setUploading(true);
    setError(null);
    setUploadPercent(0);

    try {
      const formData = new FormData();
      files.forEach(file => {
        formData.append('files', file);
      });
      formData.append('output_format', outputFormat);
      const finalVideoName = buildFinalFilename(customFilename, `merged_video.${outputFormat}`, outputFormat);
      formData.append('custom_filename', finalVideoName);

      const { data } = await uploadWithProgress('/video/merge', formData, setUploadPercent);
      setResult(data);
      toast.success('Videos merged successfully!');
    } catch (err: unknown) {
      const detail = (err as { response?: { data?: { detail?: string | Array<{ msg: string }> } } })?.response?.data?.detail;
      let msg = 'Merge failed. Please check your video files and try again.';
      if (typeof detail === 'string') {
        msg = detail;
      } else if (Array.isArray(detail) && detail.length > 0 && detail[0].msg) {
        msg = detail[0].msg;
      } else if ((err as Error)?.message) {
        msg = (err as Error).message;
      }
      setError(msg);
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  // Fast access: Global Ctrl+V paste, Enter to merge & Esc to close preview or reset
  useToolKeyboardAndPaste({
    acceptExtensions: ['video/*'],
    multiple: true,
    onPasteFiles: onDrop,
    pasteToastLabel: 'Video Merger',
    unsupportedPasteMessage: 'Please paste video files (MP4, MOV, AVI, MKV, WebM).',
    onSubmit: () => handleProcess(),
    canSubmit: files.length >= 2 && !uploading && !result && !previewTarget,
    onEscape: () => {
      if (previewTarget !== null) {
        setPreviewTarget(null);
        return;
      }
      reset();
    },
    canEscape: previewTarget !== null || (files.length > 0 && !uploading),
    allowEscapeInDialog: previewTarget !== null,
  });

  const reset = () => {
    setFiles([]);
    setResult(null);
    setError(null);
    setUploadPercent(0);
    setPreviewTarget(null);
    setPreviewUrl(null);
  };

  const totalSizeMb = files.reduce((acc, f) => acc + f.size, 0) / (1024 * 1024);

  return (
    <div className="pt-[66px] sm:pt-[72px] pb-4 sm:pb-6 px-3 sm:px-6 relative z-10 text-slate-900 dark:text-slate-100">
      <div className="max-w-7xl mx-auto space-y-2.5 sm:space-y-3">
        {/* Navigation & Header Status Bar */}
        <div className="flex items-center justify-between gap-2.5 sm:gap-3">
          <BackToToolsButton
            defaultCategory="video"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white text-xs sm:text-sm font-semibold transition-all shadow-2xs border border-slate-200/80 dark:border-slate-700/80 whitespace-nowrap shrink-0"
          />
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
              ⚡ Fast Access: <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 font-mono text-[10px] border dark:border-slate-700 shadow-2xs">Enter ↵</kbd> to merge
            </span>
            <div className="flex items-center gap-1.5 text-xs font-semibold px-2.5 sm:px-3 py-1.5 rounded-full bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-800 shadow-2xs whitespace-nowrap shrink-0">
              <Video className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400 shrink-0" />
              <span className="hidden sm:inline">ConvertX Video Studio</span>
              <span className="sm:hidden">Video Studio</span>
            </div>
          </div>
        </div>

        <GuestModeBanner className="mb-3.5 sm:mb-4" />

        {/* Dynamic Studio Workbench: Centered Hero Dropzone when empty, or 2-Column Responsive Studio Workbench */}
        {files.length === 0 && !result ? (
          <ToolDropZone
            title="Merge Video Files"
            description="Join multiple video clips into one continuous high-definition video with smooth transitions."
            icon={<Video className="w-8 h-8 text-brand-600" />}
            heading="Drag & Drop Video Files to Merge"
            dragActiveHeading="Release to Add Video Clips!"
            subtitle="Select 2 or more video clips to join into a single continuous video file"
            buttonText="Select Video Clips"
            acceptedFormats={['MP4', 'MOV', 'AVI', 'MKV', 'WEBM']}
            limitText="Max 200MB each • Fast Stitching"
            getRootProps={getRootProps}
            getInputProps={getInputProps}
            isDragActive={isDragActive}
          />
        ) : (
          /* 2-Column Horizontal Split Studio Workbench (Clips Queued or Result Ready) */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4 lg:gap-5 items-start">
            {/* Left Canvas: Video Timeline Sequence Stage (6 cols) */}
            <div className="min-w-0 lg:col-span-6 space-y-3">
              <div className="bg-white border border-slate-200/90 rounded-2xl sm:rounded-3xl p-3.5 sm:p-4 shadow-sm">
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600 font-bold shrink-0">
                      <Video className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-slate-900">Video Clip Sequence</h2>
                      <p className="text-xs text-slate-500 font-medium">
                        {files.length} {files.length === 1 ? 'clip' : 'clips'} queued • Open to verify or arrange order
                      </p>
                    </div>
                  </div>
                  {!result && (
                    <button
                      type="button"
                      onClick={reset}
                      disabled={uploading}
                      className="text-xs font-semibold text-slate-500 hover:text-rose-600 px-2.5 py-1 rounded-lg hover:bg-rose-50 transition cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Clear All
                    </button>
                  )}
                </div>

                {/* Video List Stage */}
                <div className="mt-2.5 sm:mt-3 space-y-2.5">
                  <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
                    <AnimatePresence>
                      {files.map((file, idx) => (
                        <motion.div
                          key={`${file.name}-${idx}`}
                          initial={{ opacity: 0, y: 5 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, x: -10 }}
                          className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 p-2.5 sm:p-3 rounded-xl sm:rounded-2xl bg-slate-50 hover:bg-slate-100/80 border border-slate-200/80 transition-all text-xs group"
                        >
                          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 basis-[180px]">
                            <span className="w-6 h-6 rounded-lg bg-white border border-slate-200 text-slate-600 font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <div className="w-8 h-8 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                              <Video className="w-4 h-4" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="font-bold text-slate-900 truncate" title={file.name}>{file.name}</p>
                              <p className="text-[11px] text-slate-500 font-medium whitespace-nowrap">
                                {(file.size / (1024 * 1024)).toFixed(2)} MB • Video Clip
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0 ml-auto">
                            <button
                              type="button"
                              onClick={() => setPreviewTarget({ kind: 'queue', index: idx })}
                              aria-label={`Open ${file.name}`}
                              title="Open & verify video clip before merge"
                              className="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50/90 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <Eye className="w-3.5 h-3.5 shrink-0" />
                              <span>Open</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openVideoInNewTab(file)}
                              aria-label={`Open ${file.name} in new tab`}
                              title="Open in New Tab"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 border border-slate-200/80 bg-white hover:border-rose-200 transition cursor-pointer"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === 0 || uploading}
                              onClick={() => moveFile(idx, idx - 1)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-white border border-transparent hover:border-slate-200 disabled:opacity-30 transition cursor-pointer"
                              title="Move Up in Sequence"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === files.length - 1 || uploading}
                              onClick={() => moveFile(idx, idx + 1)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-white border border-transparent hover:border-slate-200 disabled:opacity-30 transition cursor-pointer"
                              title="Move Down in Sequence"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={uploading}
                              onClick={() => removeFile(idx)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 ml-0.5 transition cursor-pointer"
                              title="Remove Clip"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </motion.div>
                      ))}
                    </AnimatePresence>
                  </div>

                  {/* Add More Dropzone */}
                  {!result && (
                    <div
                      {...getRootProps()}
                      className="border-2 border-dashed border-slate-200 hover:border-rose-400 rounded-xl sm:rounded-2xl p-3 sm:p-3.5 text-center cursor-pointer bg-slate-50/50 hover:bg-rose-50/20 transition-all flex items-center justify-center gap-2 text-xs font-semibold text-slate-600 hover:text-rose-700"
                    >
                      <input {...getInputProps()} />
                      <Plus className="w-4 h-4 shrink-0" />
                      <span>Add More Video Clips</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Right Column: Docked Control Deck (6 cols) */}
            <div className="min-w-0 lg:col-span-6 space-y-3 sm:space-y-4 lg:sticky lg:top-24">
              <div className="bg-white border border-slate-200/90 rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-sm space-y-4">
                <div>
                  <div className="flex items-center gap-2 mb-1.5">
                    <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
                      <Sliders className="w-4 h-4" />
                    </div>
                    <h1 className="text-xl font-black text-slate-900 tracking-tight">Video Merger</h1>
                  </div>
                  <p className="text-xs text-slate-600 font-medium">
                    Stitch multiple clips seamlessly into a single production-ready video.
                  </p>
                </div>

                {/* Queue Summary Pill Box */}
                <div className="grid grid-cols-2 gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-100 text-xs">
                  <div>
                    <span className="text-slate-400 block font-medium">Selected Clips</span>
                    <span className="font-bold text-slate-900 text-sm">{files.length} Videos</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block font-medium">Total Size</span>
                    <span className="font-bold text-slate-900 text-sm">{totalSizeMb.toFixed(2)} MB</span>
                  </div>
                </div>

                {/* Format Settings */}
                <div className="space-y-3">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                    Export Format
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {['mp4', 'mov', 'mkv'].map(fmt => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => setOutputFormat(fmt)}
                        className={`py-2 px-3 rounded-xl border text-xs font-bold uppercase transition ${
                          outputFormat === fmt
                            ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                            : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        {fmt}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Progress Indicator */}
                {uploading && (
                  <div className="space-y-2">
                    <div className="flex justify-between text-xs font-bold text-slate-600">
                      <span>Merging Video Clips...</span>
                      <span>{uploadPercent}%</span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                      <div
                        className="bg-rose-600 h-full transition-all duration-300"
                        style={{ width: `${uploadPercent}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Error Banner */}
                {error && (
                  <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                    {error}
                  </div>
                )}

                {/* Custom Output Name */}
                {!result && (
                  <CustomOutputNameField
                    value={customFilename}
                    onChange={setCustomFilename}
                    extension={outputFormat}
                    defaultName={`merged_video.${outputFormat}`}
                    placeholder={`merged_video.${outputFormat}`}
                    onResetDefault={() => setCustomFilename(`merged_video.${outputFormat}`)}
                  />
                )}

                {/* Process Button */}
                {!result && (
                  <button
                    type="button"
                    disabled={files.length < 2 || uploading}
                    onClick={handleProcess}
                    className={`w-full py-3.5 px-6 rounded-2xl text-sm font-bold flex items-center justify-center gap-2.5 transition active:scale-[0.99] ${
                      files.length < 2 || uploading
                        ? 'bg-slate-100 border border-slate-200/90 text-slate-500 font-bold cursor-not-allowed shadow-2xs'
                        : 'bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white shadow-md shadow-brand-500/20 cursor-pointer'
                    }`}
                    id="video-merge-submit-btn"
                  >
                    {uploading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" /> Merging Video Clips...
                      </>
                    ) : (
                      <>
                        <Video className={`w-4 h-4 ${files.length < 2 ? 'text-slate-400' : 'text-white'}`} />
                        <span>Merge {files.length} {files.length === 1 ? 'Video Clip' : 'Video Clips'}</span>
                        <kbd className={`hidden sm:inline-block ml-1 px-1.5 py-0.5 rounded font-mono text-[10px] ${files.length < 2 ? 'bg-slate-200 text-slate-600' : 'bg-white/20 text-white'}`}>
                          ↵
                        </kbd>
                      </>
                    )}
                  </button>
                )}

                {/* Success Result Deck */}
                {result && (() => {
                  const dlName = buildFinalFilename(customFilename, result.filename || `merged_video.${outputFormat}`, outputFormat);
                  return (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="p-5 rounded-2xl bg-white border border-slate-200/90 space-y-4 text-center shadow-xs"
                    >
                      <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-200/90 flex items-center justify-center mx-auto shadow-2xs">
                        <CheckCircle className="w-6 h-6 text-emerald-600" />
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-slate-900">Video Merged Successfully!</h3>
                        <p className="text-xs text-slate-600 font-mono truncate max-w-xs mx-auto mt-0.5" title={dlName}>
                          {dlName}
                        </p>
                      </div>

                      {/* Video Player */}
                      {result.download_url && !gate.isSubscriptionLocked && (
                        <div className="space-y-2">
                          <div className="bg-slate-900 p-2 rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
                            <video
                              controls
                              className="w-full max-h-48 rounded-lg"
                              src={getDownloadUrlWithToken(result.download_url, dlName)}
                            />
                          </div>
                          <div className="flex items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => setPreviewTarget({ kind: 'merged' })}
                              className="flex-1 py-2 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Open Merged Video</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openVideoInNewTab('merged')}
                              aria-label="Open merged video in new tab"
                              title="Open in New Tab"
                              className="p-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 transition cursor-pointer"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="space-y-2 pt-1">
                        <SubscriptionDownloadGate gate={gate} actionLabel="downloading the merged video file">
                          <a
                            href={getDownloadUrlWithToken(result.download_url, dlName)}
                            download={dlName}
                            className="w-full bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white font-bold py-3 px-4 rounded-xl text-xs flex items-center justify-center gap-2 shadow-md shadow-brand-500/20 transition cursor-pointer"
                            id="video-merge-download-btn"
                          >
                            <Download className="w-4 h-4" /> Download Merged Video
                          </a>
                        </SubscriptionDownloadGate>
                      <button
                        type="button"
                        onClick={reset}
                        className="w-full py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" /> Merge More Clips
                      </button>
                    </div>
                  </motion.div>
                );
              })()}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Video Verification Preview Modal */}
      {previewTarget && (() => {
        const isMerged = previewTarget.kind === 'merged';
        const activeClip = !isMerged ? files[previewTarget.index] : undefined;
        if (!isMerged && !activeClip) return null;

        const mergedName = result
          ? buildFinalFilename(customFilename, result.filename || `merged_video.${outputFormat}`, outputFormat)
          : `merged_video.${outputFormat}`;
        const modalTitle = isMerged ? mergedName : activeClip!.name;
        const badgeText = isMerged
          ? 'Merged Output'
          : `Clip ${previewTarget.index + 1} of ${files.length}`;
        const sizeMb = !isMerged && activeClip
          ? (activeClip.size / (1024 * 1024)).toFixed(2)
          : null;

        const modalContent = (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Video Preview: ${modalTitle}`}
            onClick={(e) => {
              if (e.target === e.currentTarget) setPreviewTarget(null);
            }}
            className="fixed inset-0 z-[9999] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
          >
            <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col border border-slate-200 dark:border-slate-800 overflow-hidden">
              {/* Modal Header */}
              <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 shrink-0">
                <div className="flex items-center gap-3 min-w-0 flex-1 basis-[220px]">
                  <div className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0">
                    <Video className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 shrink-0">
                        {badgeText}
                      </span>
                      <h3
                        className="font-bold text-slate-900 dark:text-white text-sm sm:text-base truncate max-w-[200px] sm:max-w-md"
                        title={modalTitle}
                      >
                        {modalTitle}
                      </h3>
                    </div>
                    {sizeMb && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                        {sizeMb} MB • Video Clip Verification
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openVideoInNewTab(isMerged ? 'merged' : activeClip!)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    title="Open video in a dedicated browser tab"
                  >
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    <span>Open in New Tab</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewTarget(null)}
                    aria-label="Close preview"
                    title="Close preview (Esc)"
                    className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700 transition-colors cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Video Stage */}
              <div className="p-3 sm:p-4 bg-slate-950 flex-1 min-h-0 flex items-center justify-center">
                {previewUrl ? (
                  <video
                    key={previewUrl}
                    controls
                    autoPlay
                    playsInline
                    src={previewUrl}
                    aria-label={`Video Player - ${modalTitle}`}
                    className="w-full max-h-[60vh] rounded-xl bg-black shadow-2xl"
                  />
                ) : (
                  <div className="text-center p-8 text-slate-400 text-xs">
                    Preview unavailable in this environment.
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="px-4 sm:px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3 shrink-0">
                {!isMerged && files.length > 1 ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={previewTarget.index <= 0}
                      onClick={() =>
                        setPreviewTarget((prev) =>
                          prev && prev.kind === 'queue' && prev.index > 0
                            ? { kind: 'queue', index: prev.index - 1 }
                            : prev
                        )
                      }
                      className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>Previous Clip</span>
                    </button>
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400 px-1">
                      {previewTarget.index + 1} / {files.length}
                    </span>
                    <button
                      type="button"
                      disabled={previewTarget.index >= files.length - 1}
                      onClick={() =>
                        setPreviewTarget((prev) =>
                          prev && prev.kind === 'queue' && prev.index < files.length - 1
                            ? { kind: 'queue', index: prev.index + 1 }
                            : prev
                        )
                      }
                      className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>Next Clip</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Inspect video playback and audio before merging or downloading.
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => setPreviewTarget(null)}
                  className="px-4 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer ml-auto"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );

        if (typeof document !== 'undefined' && document.body) {
          return createPortal(modalContent, document.body);
        }
        return modalContent;
      })()}
    </div>
  );
};

export default VideoMergerTool;
