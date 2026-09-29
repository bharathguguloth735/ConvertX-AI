import React, { useState, useCallback, useEffect } from 'react';
import { useDropzone } from 'react-dropzone';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Upload, X, Music, CheckCircle, Download, RefreshCw,
  Loader2, ArrowUp, ArrowDown, Plus, Sliders
} from 'lucide-react';
import { uploadWithProgress } from '@/api/client';
import toast from 'react-hot-toast';
import { getDownloadUrlWithToken } from '@/utils/downloadHelper';
import BackToToolsButton from '@/components/BackToToolsButton';

interface MergeResult {
  output_file_id: string;
  filename: string;
  download_url: string;
}

export const AudioMergerTool: React.FC = () => {
  const [files, setFiles] = useState<File[]>([]);
  const [outputFormat, setOutputFormat] = useState('mp3');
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

  // Fast access: Global paste handler (Ctrl+V)
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const pastedFiles: File[] = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.kind === 'file') {
          const f = item.getAsFile();
          if (f && (f.type.startsWith('audio/') || /\.(mp3|wav|aac|ogg|flac|m4a)$/i.test(f.name))) {
            pastedFiles.push(f);
          }
        }
      }
      if (pastedFiles.length > 0) {
        onDrop(pastedFiles);
        toast.success(`Pasted ${pastedFiles.length} audio file(s)`);
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [onDrop]);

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

  // Fast access: Keyboard shortcut (Enter to process, Esc to reset)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key === 'Enter' && files.length >= 2 && !uploading && !result) {
        e.preventDefault();
        handleProcess();
      } else if (e.key === 'Escape' && files.length > 0 && !uploading) {
        reset();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [files.length, uploading, result]);

  const reset = () => {
    setFiles([]);
    setResult(null);
    setError(null);
    setUploadPercent(0);
  };

  const totalSizeMb = files.reduce((acc, f) => acc + f.size, 0) / (1024 * 1024);

  return (
    <div className="min-h-screen pt-28 sm:pt-32 pb-20 px-4 sm:px-6 relative z-10 text-slate-900 bg-slate-50/50">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Navigation & Header Status Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <BackToToolsButton
            defaultCategory="audio"
            className="text-slate-600 hover:text-slate-900 font-semibold"
          />
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
              ⚡ Fast Access: <kbd className="px-1.5 py-0.5 rounded bg-white font-mono text-[10px] border shadow-2xs">Enter ↵</kbd> to merge
            </span>
            <div className="flex items-center gap-2 text-xs font-bold px-3.5 py-1.5 rounded-full bg-violet-50 text-violet-700 border border-violet-200 shadow-2xs">
              <Music className="w-3.5 h-3.5 text-violet-600" />
              <span>ConvertX Audio Studio</span>
            </div>
          </div>
        </div>

        {/* Dynamic Studio Workbench: Centered Hero Dropzone when empty, or 2-Column Responsive Studio Workbench */}
        {files.length === 0 && !result ? (
          <div className="max-w-3xl mx-auto space-y-8 text-center pt-2">
            {/* Centered Tool Hero */}
            <div className="space-y-3">
              <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-violet-50 to-indigo-50 border border-violet-200/80 flex items-center justify-center text-3xl mx-auto shadow-md">
                <Music className="w-8 h-8 text-violet-600" />
              </div>
              <h1 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
                Merge Audio Files
              </h1>
              <p className="text-slate-600 text-sm sm:text-base max-w-xl mx-auto font-medium">
                Combine multiple audio tracks into a seamless single audio file with studio quality.
              </p>
            </div>

            {/* Centered Large Dropzone */}
            <div
              {...getRootProps()}
              id="file-drop-zone"
              className={`relative rounded-2xl sm:rounded-3xl border-2 border-dashed p-6 sm:p-10 md:p-14 text-center cursor-pointer transition-all duration-300 min-h-[280px] sm:min-h-[360px] flex flex-col items-center justify-center overflow-hidden bg-white shadow-xl ${
                isDragActive
                  ? 'border-violet-500 bg-violet-50/40 shadow-violet-500/20 scale-[1.01]'
                  : 'border-slate-300 hover:border-violet-500 hover:bg-slate-50/50'
              }`}
            >
              <input {...getInputProps()} id="audio-merger-file-input" />

              {/* Geometric Grid Background */}
              <div
                className="absolute inset-0 opacity-20 pointer-events-none"
                style={{
                  backgroundImage: 'radial-gradient(circle at 1px 1px, #8b5cf6 1px, transparent 0)',
                  backgroundSize: '24px 24px',
                }}
              />

              {/* Upload Icon */}
              <div className="relative mb-5">
                <div
                  className={`w-20 h-20 rounded-3xl mx-auto flex items-center justify-center transition-all duration-300 shadow-md ${
                    isDragActive
                      ? 'bg-violet-600 text-white scale-110 shadow-violet-500/30'
                      : 'bg-gradient-to-br from-violet-50 via-purple-50 to-white text-violet-600 border border-violet-200'
                  }`}
                >
                  <Upload className="w-10 h-10" />
                </div>
                <div className="absolute -bottom-2 -right-2 bg-violet-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow">
                  CONVERTX
                </div>
              </div>

              <h2 className="text-xl sm:text-2xl font-black text-slate-900 mb-2 tracking-tight">
                {isDragActive ? 'Release to Add Audio Tracks!' : 'Drag & Drop Audio Files to Merge'}
              </h2>
              <p className="text-slate-500 text-sm font-medium max-w-md mb-6">
                Select 2 or more audio tracks to combine into a single seamless audio file
              </p>

              {/* Primary Browse Button */}
              <button
                type="button"
                className="btn-primary py-3 px-8 text-sm font-bold rounded-2xl shadow-md shadow-violet-500/20 mb-6 cursor-pointer pointer-events-none"
              >
                <Upload className="w-4 h-4 mr-2" />
                <span>Select Audio Files</span>
              </button>

              {/* Formats & Limit Footer */}
              <div className="flex flex-wrap items-center justify-center gap-1.5 max-w-lg">
                <span className="text-[11px] px-2.5 py-0.5 bg-slate-100 border border-slate-200 rounded-md font-mono text-slate-700 font-semibold uppercase shadow-2xs">
                  MP3
                </span>
                <span className="text-[11px] px-2.5 py-0.5 bg-slate-100 border border-slate-200 rounded-md font-mono text-slate-700 font-semibold uppercase shadow-2xs">
                  WAV
                </span>
                <span className="text-[11px] px-2.5 py-0.5 bg-slate-100 border border-slate-200 rounded-md font-mono text-slate-700 font-semibold uppercase shadow-2xs">
                  AAC
                </span>
                <span className="text-[11px] px-2.5 py-0.5 bg-slate-100 border border-slate-200 rounded-md font-mono text-slate-700 font-semibold uppercase shadow-2xs">
                  FLAC
                </span>
                <span className="text-[11px] px-2.5 py-0.5 bg-slate-100 border border-slate-200 rounded-md font-mono text-slate-700 font-semibold uppercase shadow-2xs">
                  OGG
                </span>
                <span className="text-[11px] px-2.5 py-0.5 bg-slate-100 border border-slate-200 rounded-md font-mono text-slate-700 font-semibold uppercase shadow-2xs">
                  M4A
                </span>
                <span className="text-xs text-slate-400 font-mono ml-2">Max 100MB each • Lossless Sequence</span>
              </div>

              <div className="mt-4 text-[11px] text-slate-400 font-medium">
                💡 Tip: You can also paste copied audio files directly with <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600 font-mono font-bold">Ctrl+V</kbd>
              </div>
            </div>
          </div>
        ) : (
          /* 2-Column Horizontal Split Studio Workbench (Tracks Queued or Result Ready) */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Canvas: Track Sequence Workbench (6 cols) */}
            <div className="lg:col-span-6 space-y-4">
              <div className="bg-white border border-slate-200/90 rounded-3xl p-6 shadow-sm">
                <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-violet-50 border border-violet-100 flex items-center justify-center text-violet-600 font-bold">
                      <Music className="w-4 h-4" />
                    </div>
                    <div>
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
                      className="text-xs font-semibold text-slate-500 hover:text-rose-600 px-2.5 py-1 rounded-lg hover:bg-rose-50 transition cursor-pointer"
                    >
                      Clear All
                    </button>
                  )}
                </div>

                {/* Track List */}
                <div className="mt-5 space-y-4">
                  <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                    <AnimatePresence>
                      {files.map((file, idx) => (
                        <motion.div
                          key={`${file.name}-${idx}`}
                          initial={{ opacity: 0, y: 5 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, x: -10 }}
                          className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 hover:bg-slate-100/80 border border-slate-200/80 transition-all text-xs group"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-6 h-6 rounded-lg bg-white border border-slate-200 text-slate-600 font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <div className="w-8 h-8 rounded-xl bg-violet-100 text-violet-600 flex items-center justify-center shrink-0">
                              <Music className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-slate-900 truncate max-w-xs sm:max-w-md">{file.name}</p>
                              <p className="text-[11px] text-slate-500 font-medium">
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
                      className="border-2 border-dashed border-slate-200 hover:border-violet-400 rounded-2xl p-4 text-center cursor-pointer bg-slate-50/50 hover:bg-violet-50/20 transition-all flex items-center justify-center gap-2 text-xs font-semibold text-slate-600 hover:text-violet-700"
                    >
                      <input {...getInputProps()} />
                      <Plus className="w-4 h-4" />
                      <span>Add More Audio Tracks</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Right Column: Docked Control Deck (6 cols) */}
            <div className="lg:col-span-6 space-y-5 lg:sticky lg:top-24">
              <div className="bg-white border border-slate-200/90 rounded-3xl p-6 shadow-sm space-y-6">
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <div className="w-8 h-8 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center">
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
                            ? 'bg-violet-600 text-white border-violet-600 shadow-xs'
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
                        className="bg-violet-600 h-full transition-all duration-300"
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
                        : 'bg-violet-600 hover:bg-violet-700 text-white shadow-violet-200 cursor-pointer'
                    }`}
                  >
                    {uploading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" /> Merging Tracks...
                      </>
                    ) : (
                      <>
                        <Music className={`w-4 h-4 ${files.length < 2 ? 'text-slate-400' : 'text-white'}`} />
                        <span>Merge {files.length} Audio Tracks</span>
                        <kbd className={`hidden sm:inline-block ml-1 px-1.5 py-0.5 rounded font-mono text-[10px] ${files.length < 2 ? 'bg-slate-200 text-slate-600' : 'bg-white/20 text-white'}`}>
                          ↵
                        </kbd>
                      </>
                    )}
                  </button>
                )}

                {/* Success Result Deck */}
                {result && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="p-5 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 space-y-4 text-center"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-xs">
                      <CheckCircle className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900">Audio Merged Successfully!</h3>
                      <p className="text-xs text-slate-600 font-mono truncate max-w-xs mx-auto mt-0.5">
                        {result.filename}
                      </p>
                    </div>

                    {/* Audio Player */}
                    {result.download_url && (
                      <div className="bg-white p-2.5 rounded-xl border border-slate-200 shadow-2xs">
                        <audio
                          controls
                          className="w-full h-9"
                          src={getDownloadUrlWithToken(result.download_url)}
                        />
                      </div>
                    )}

                    <div className="space-y-2 pt-1">
                      <a
                        href={getDownloadUrlWithToken(result.download_url)}
                        download={result.filename}
                        className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 px-4 rounded-xl text-xs flex items-center justify-center gap-2 shadow-xs transition cursor-pointer"
                        id="audio-merge-download-btn"
                      >
                        <Download className="w-4 h-4" /> Download Merged Audio
                      </a>
                      <button
                        type="button"
                        onClick={reset}
                        className="w-full py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" /> Merge More Tracks
                      </button>
                    </div>
                  </motion.div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AudioMergerTool;
