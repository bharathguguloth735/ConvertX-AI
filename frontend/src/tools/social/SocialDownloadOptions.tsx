import React from 'react';
import { motion } from 'framer-motion';
import {
  Download, Lock, Copy, Check, Film, Music,
  Image as ImageIcon, RefreshCw, CheckCircle2, ExternalLink
} from 'lucide-react';
import { SocialMediaMetadata, SocialMediaOption } from '@/types';
import { getDownloadUrlWithToken } from '@/utils/downloadHelper';

interface SocialDownloadOptionsProps {
  metadata: SocialMediaMetadata;
  activeDownloadingId: string | null;
  downloadResult: {
    download_url: string;
    filename: string;
    file_size: number;
    expires_at?: string;
  } | null;
  copiedCaption: boolean;
  onCopyCaption: () => void;
  onDirectDownload: (option: SocialMediaOption) => void;
  onClear: () => void;
}

export const SocialDownloadOptions: React.FC<SocialDownloadOptionsProps> = ({
  metadata,
  activeDownloadingId,
  downloadResult,
  copiedCaption,
  onCopyCaption,
  onDirectDownload,
  onClear,
}) => {
  const formatBytes = (bytes?: number) => {
    if (!bytes) return 'N/A';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  return (
    <div className="flex-1 min-w-0 w-full">
      {/* Header Badges */}
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-purple-100 text-purple-800 border border-purple-200">
          {metadata.platform}
        </span>
        <span className="px-3 py-1 rounded-full text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5 text-emerald-600" /> Public Access Verified
        </span>
      </div>

      {/* Author Info */}
      <div className="flex items-center gap-2.5 mb-3.5">
        <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-pink-500 to-purple-600 flex items-center justify-center text-xs font-bold text-white shadow-sm flex-shrink-0">
          {metadata.author ? metadata.author[0].toUpperCase() : 'U'}
        </div>
        <span className="text-sm font-bold text-slate-900 truncate">
          {metadata.author || 'Content Creator'}
        </span>
      </div>

      {/* Title / Caption */}
      <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 mb-6 relative group shadow-2xs">
        <p className="text-slate-800 text-xs sm:text-sm line-clamp-3 leading-relaxed font-medium">
          {metadata.title || 'Public Media'}
        </p>
        {metadata.title && (
          <button
            type="button"
            onClick={onCopyCaption}
            className="mt-2 text-xs text-purple-700 hover:text-purple-900 font-bold inline-flex items-center gap-1.5 transition-colors"
          >
            {copiedCaption ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" /> Copied!
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" /> Copy Caption
              </>
            )}
          </button>
        )}
      </div>

      {/* Download Buttons Section */}
      <div>
        <div className="flex items-center justify-between mb-3.5">
          <span className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
            <Download className="w-4 h-4 text-purple-600" /> Choose Download Format
          </span>
          <span className="text-xs font-mono text-slate-600 font-semibold bg-slate-100 px-2.5 py-0.5 rounded-full border border-slate-200">
            {metadata.options.length} Options Available
          </span>
        </div>

        {/* Download Buttons Grid */}
        <div className="space-y-3">
          {metadata.options.map((opt) => {
            const isDownloading = activeDownloadingId === opt.id;
            const isVideo = opt.media_type === 'video';
            const isAudio = opt.media_type === 'audio';

            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onDirectDownload(opt)}
                disabled={Boolean(activeDownloadingId)}
                className={`w-full py-3.5 px-4 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-between transition-all transform hover:scale-[1.01] active:scale-[0.99] ${
                  isVideo
                    ? 'bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white shadow-md shadow-indigo-600/20 border border-indigo-400/30'
                    : isAudio
                    ? 'bg-gradient-to-r from-purple-700 to-pink-700 hover:from-purple-600 hover:to-pink-600 text-white shadow-md border border-purple-400/30'
                    : 'bg-slate-900 hover:bg-slate-800 text-white border border-slate-800 shadow-md'
                } disabled:opacity-60`}
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-black/25 flex items-center justify-center">
                    {isVideo ? (
                      <Film className="w-4 h-4 text-cyan-300" />
                    ) : isAudio ? (
                      <Music className="w-4 h-4 text-pink-300" />
                    ) : (
                      <ImageIcon className="w-4 h-4 text-emerald-300" />
                    )}
                  </div>
                  <div className="text-left">
                    <div className="font-bold flex items-center gap-2">
                      {opt.label}
                      {isVideo && (
                        <span className="bg-cyan-400/20 text-cyan-200 text-[10px] px-1.5 py-0.5 rounded font-mono uppercase font-bold">
                          HD
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] opacity-85 uppercase font-mono">
                      {opt.format} • {opt.quality}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {opt.file_size_approx && (
                    <span className="text-xs font-mono font-semibold bg-black/25 px-2.5 py-1 rounded-lg backdrop-blur-xs">
                      ~{formatBytes(opt.file_size_approx)}
                    </span>
                  )}
                  <div className="p-2 rounded-lg bg-white/15">
                    {isDownloading ? (
                      <RefreshCw className="w-4 h-4 animate-spin text-white" />
                    ) : (
                      <Download className="w-4 h-4" />
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Quick Reset */}
        <div className="mt-4 flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={onClear}
            className="text-xs text-slate-600 hover:text-slate-900 transition-colors flex items-center gap-1.5 py-1 font-semibold"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Download Another Video
          </button>

          <a
            href={metadata.source_url}
            target="_blank"
            rel="noreferrer"
            className="text-xs text-purple-700 hover:text-purple-900 transition-colors flex items-center gap-1 font-bold"
          >
            View on {metadata.platform ? metadata.platform.charAt(0).toUpperCase() + metadata.platform.slice(1) : 'Source'} <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        {/* Download Ready Banner */}
        {downloadResult && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-4 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm flex items-center justify-between gap-3 shadow-md"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
              <div className="truncate">
                <p className="font-bold text-slate-900 truncate">{downloadResult.filename}</p>
                <p className="text-xs text-emerald-700 font-mono font-medium">
                  Downloaded ({formatBytes(downloadResult.file_size)})
                </p>
              </div>
            </div>

            <a
              href={getDownloadUrlWithToken(downloadResult.download_url, downloadResult.filename)}
              download={downloadResult.filename}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex-shrink-0 flex items-center gap-1.5 shadow-md"
            >
              <Download className="w-3.5 h-3.5" /> Save Again
            </a>
          </motion.div>
        )}
      </div>
    </div>
  );
};
