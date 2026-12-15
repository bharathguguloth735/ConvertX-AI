import React, { useState, useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X, Music, CheckCircle, Download, RefreshCw,
  Loader2, ArrowUp, ArrowDown, Plus, Sliders
} from 'lucide-react';
import { uploadWithProgress } from '@/api/client';
import toast from 'react-hot-toast';
import { getDownloadUrlWithToken } from '@/utils/downloadHelper';
import BackToToolsButton from '@/components/BackToToolsButton';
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

export const AudioMergerTool: React.FC = () => {
  const gate = useToolSubscriptionGate('audio-merge', 'Audio Merger');
  const [files, setFiles] = useState<File[]>([]);
  const [outputFormat, setOutputFormat] = useState('mp3');
  const [customFilename, setCustomFilename] = useState('merged_audio.mp3');
  const [uploading, setUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [result, setResult] = useState<MergeResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const onDrop = useCallback((accepted: File[]) => {
    const validFiles = accepted.filter(f => f.size <= 100 * 1024 * 1024);
    if (validFiles.length < accepted.length) {
      toast.error('Some files were ignored because they exceed 100MB');
    }
    if (files.length + validFiles.length > 20) {
      toast.error('Maximum 20 audio tracks allowed');
      return;
    }
    setFiles(prev => [...prev, ...validFiles]);
    setResult(null);
    setError(null);
  }, [files]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'audio/*': ['.mp3', '.wav', '.aac', '.ogg', '.flac', '.m4a']
    },
    multiple: true,
  });

  // Global Ctrl+V paste and keyboard shortcuts handled via shared useToolKeyboardAndPaste hook below

  const removeFile = (index: number) => {
    setFiles(prev => prev.filter((_, i) => i !== index));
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
      toast.error('Please upload at least 2 audio files to merge');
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
      const finalAudioName = buildFinalFilename(customFilename, `merged_audio.${outputFormat}`, outputFormat);
      formData.append('custom_filename', finalAudioName);

      const { data } = await uploadWithProgress('/audio/merge', formData, setUploadPercent);
      setResult(data);
      toast.success('Audio files merged successfully!');
    } catch (err: unknown) {
      const detail = (err as { response?: { data?: { detail?: string | Array<{ msg: string }> } } })?.response?.data?.detail;
      let msg = 'Merge failed. Please check your files and try again.';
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

  // Fast access: Global Ctrl+V paste, Enter to merge & Esc to reset
  useToolKeyboardAndPaste({
    acceptExtensions: ['audio/*'],
    multiple: true,
    onPasteFiles: onDrop,
    pasteToastLabel: 'Audio Merger',
    unsupportedPasteMessage: 'Please paste audio files (MP3, WAV, AAC, OGG, FLAC, M4A).',
    onSubmit: () => handleProcess(),
    canSubmit: files.length >= 2 && !uploading && !result,
    onEscape: () => reset(),
    canEscape: files.length > 0 && !uploading,
  });

  const reset = () => {
    setFiles([]);
    setResult(null);
    setError(null);
    setUploadPercent(0);
  };

  const totalSizeMb = files.reduce((acc, f) => acc + f.size, 0) / (1024 * 1024);

  return (
    <div className="pt-[66px] sm:pt-[72px] pb-4 sm:pb-6 px-3 sm:px-6 relative z-10 text-slate-900 dark:text-slate-100">
      <div className="max-w-7xl mx-auto space-y-2.5 sm:space-y-3">
        {/* Navigation & Header Status Bar */}
        <div className="flex items-center justify-between gap-2.5 sm:gap-3">
          <BackToToolsButton
            defaultCategory="audio"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white text-xs sm:text-sm font-semibold transition-all shadow-2xs border border-slate-200/80 dark:border-slate-700/80 whitespace-nowrap shrink-0"
          />
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
              ⚡ Fast Access: <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 font-mono text-[10px] border dark:border-slate-700 shadow-2xs">Enter ↵</kbd> to merge
            </span>
            <div className="flex items-center gap-1.5 text-xs font-semibold px-2.5 sm:px-3 py-1.5 rounded-full bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-800 shadow-2xs whitespace-nowrap shrink-0">
              <Music className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400 shrink-0" />
              <span className="hidden sm:inline">ConvertX Audio Studio</span>
              <span className="sm:hidden">Audio Studio</span>
            </div>
          </div>
        </div>

        <GuestModeBanner className="mb-2.5 sm:mb-3" />

        {/* Dynamic Studio Workbench: Centered Hero Dropzone when empty, or 2-Column Responsive Studio Workbench */}
        {files.length === 0 && !result ? (
          <ToolDropZone
            title="Merge Audio Files"
            description="Combine multiple audio tracks into a seamless single audio file with studio quality."
            icon={<Music className="w-8 h-8 text-brand-600" />}
            heading="Drag & Drop Audio Files to Merge"
            dragActiveHeading="Release to Add Audio Tracks!"
            subtitle="Select 2 or more audio tracks to combine into a single seamless audio file"
            buttonText="Select Audio Files"
            acceptedFormats={['MP3', 'WAV', 'AAC', 'FLAC', 'OGG', 'M4A']}
            limitText="Max 100MB each • Lossless Sequence"
            getRootProps={getRootProps}
            getInputProps={getInputProps}
            isDragActive={isDragActive}
          />
        ) : (
          /* 2-Column Horizontal Split Studio Workbench (Tracks Queued or Result Ready) */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4 lg:gap-5 items-start">
            {/* Left Canvas: Track Sequence Workbench (6 cols) */}
            <div className="min-w-0 lg:col-span-6 space-y-3">
              <div className="bg-white border border-slate-200/90 rounded-2xl sm:rounded-3xl p-3.5 sm:p-4 shadow-sm">
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-violet-50 border border-violet-100 flex items-center justify-center text-violet-600 font-bold shrink-0">
                      <Music className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-slate-900">Audio Track Timeline</h2>
                      <p className="text-xs text-slate-500 font-medium">
                        {files.length} tracks queued • Drag or reorder sequence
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

                {/* Track List */}
                <div className="mt-2.5 sm:mt-3 space-y-2.5">
                  <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
                    <AnimatePresence>
                      {files.map((file, idx) => (
                        <motion.div
                          key={`${file.name}-${idx}`}
                          initial={{ opacity: 0, y: 5 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, x: -10 }}
                          className="flex items-center justify-between gap-2 p-2.5 sm:p-3 rounded-xl sm:rounded-2xl bg-slate-50 hover:bg-slate-100/80 border border-slate-200/80 transition-all text-xs group"
                        >
                          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                            <span className="w-6 h-6 rounded-lg bg-white border border-slate-200 text-slate-600 font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <div className="w-8 h-8 rounded-xl bg-violet-100 text-violet-600 flex items-center justify-center shrink-0">
                              <Music className="w-4 h-4" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="font-bold text-slate-900 truncate">{file.name}</p>
                              <p className="text-[11px] text-slate-500 font-medium whitespace-nowrap">
                                {(file.size / (1024 * 1024)).toFixed(2)} MB • Audio Track
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0 || uploading}
                              onClick={() => moveFile(idx, idx - 1)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-white border border-transparent hover:border-slate-200 disabled:opacity-30 transition cursor-pointer"
                              title="Move Up in Merge Order"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === files.length - 1 || uploading}
                              onClick={() => moveFile(idx, idx + 1)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-white border border-transparent hover:border-slate-200 disabled:opacity-30 transition cursor-pointer"
                              title="Move Down in Merge Order"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={uploading}
                              onClick={() => removeFile(idx)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 ml-1 transition cursor-pointer"
                              title="Remove Track"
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
                      className="border-2 border-dashed border-slate-200 hover:border-brand-500 rounded-xl sm:rounded-2xl p-3 sm:p-3.5 text-center cursor-pointer bg-slate-50/50 hover:bg-brand-50/30 transition-all flex items-center justify-center gap-2 text-xs font-semibold text-slate-600 hover:text-brand-700"
                    >
                      <input {...getInputProps()} />
                      <Plus className="w-4 h-4 shrink-0" />
                      <span>Add More Audio Tracks</span>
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
                    <div className="w-8 h-8 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center">
                      <Sliders className="w-4 h-4" />
                    </div>
                    <h1 className="text-xl font-black text-slate-900 tracking-tight">Audio Merger</h1>
                  </div>
                  <p className="text-xs text-slate-600 font-medium">
                    Concatenate multi-track audio recordings with zero transcoding loss.
                  </p>
                </div>

                {/* Queue Summary Pill Box */}
                <div className="grid grid-cols-2 gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-100 text-xs">
                  <div>
                    <span className="text-slate-400 block font-medium">Selected Files</span>
                    <span className="font-bold text-slate-900 text-sm">{files.length} Tracks</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block font-medium">Total Volume</span>
                    <span className="font-bold text-slate-900 text-sm">{totalSizeMb.toFixed(2)} MB</span>
                  </div>
                </div>

                {/* Format Settings */}
                <div className="space-y-3">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                    Export Audio Format
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {['mp3', 'wav', 'aac', 'flac'].map(fmt => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => setOutputFormat(fmt)}
                        className={`py-2 px-3 rounded-xl border text-xs font-bold uppercase transition ${
                          outputFormat === fmt
                            ? 'bg-brand-600 text-white border-brand-600 shadow-xs'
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
                      <span>Merging Audio Clips...</span>
                      <span>{uploadPercent}%</span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                      <div
                        className="bg-brand-600 h-full transition-all duration-300"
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
                    defaultName={`merged_audio.${outputFormat}`}
                    placeholder={`merged_audio.${outputFormat}`}
                    onResetDefault={() => setCustomFilename(`merged_audio.${outputFormat}`)}
                  />
                )}

                {/* Process Button */}
                {!result && (
                  <button
                    type="button"
                    disabled={files.length < 2 || uploading}
                    onClick={handleProcess}
                    id="audio-merge-process-btn"
                    className={`w-full py-4 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition ${
                      files.length < 2 || uploading
                        ? 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200'
                        : 'bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white shadow-brand-500/20 cursor-pointer'
                    }`}
                  >
                    {uploading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" /> Merging Tracks...
                      </>
                    ) : (
                      <>
                        <Music className={`w-4 h-4 ${files.length < 2 ? 'text-slate-400' : 'text-white'}`} />
                        <span>Merge {files.length} {files.length === 1 ? 'Audio Track' : 'Audio Tracks'}</span>
                        <kbd className={`hidden sm:inline-block ml-1 px-1.5 py-0.5 rounded font-mono text-[10px] ${files.length < 2 ? 'bg-slate-200 text-slate-600' : 'bg-white/20 text-white'}`}>
                          ↵
                        </kbd>
                      </>
                    )}
                  </button>
                )}

                {/* Success Result Deck */}
                {result && (() => {
                  const dlName = buildFinalFilename(customFilename, result.filename || `merged_audio.${outputFormat}`, outputFormat);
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
                        <h3 className="text-base font-bold text-slate-900">Audio Merged Successfully!</h3>
                        <p className="text-xs text-slate-600 font-mono truncate max-w-xs mx-auto mt-0.5" title={dlName}>
                          {dlName}
                        </p>
                      </div>

                      {/* Audio Player */}
                      {result.download_url && !gate.isSubscriptionLocked && (
                        <div className="bg-white p-2.5 rounded-xl border border-slate-200 shadow-2xs">
                          <audio
                            controls
                            className="w-full h-9"
                            src={getDownloadUrlWithToken(result.download_url, dlName)}
                          />
                        </div>
                      )}

                      <div className="space-y-2 pt-1">
                        <SubscriptionDownloadGate gate={gate} actionLabel="downloading the merged audio file">
                          <a
                            href={getDownloadUrlWithToken(result.download_url, dlName)}
                            download={dlName}
                            className="w-full bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white font-bold py-3 px-4 rounded-xl text-xs flex items-center justify-center gap-2 shadow-md shadow-brand-500/20 transition cursor-pointer"
                            id="audio-merge-download-btn"
                          >
                            <Download className="w-4 h-4" /> Download Merged Audio
                          </a>
                        </SubscriptionDownloadGate>
                      <button
                        type="button"
                        onClick={reset}
                        className="w-full py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" /> Merge More Tracks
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
    </div>
  );
};

export default AudioMergerTool;
