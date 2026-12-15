import React from 'react';
import { motion } from 'framer-motion';
import {
  Download, Lock, Copy, Check, Film, Music,
  Image as ImageIcon, RefreshCw, CheckCircle2, ExternalLink
} from 'lucide-react';
import { SocialMediaMetadata, SocialMediaOption } from '@/types';
import { getDownloadUrlWithToken } from '@/utils/downloadHelper';
import { SubscriptionDownloadGate } from '@/components/SubscriptionDownloadGate';
import type { ToolSubscriptionGateState } from '@/hooks/useToolSubscriptionGate';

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
  gate?: ToolSubscriptionGateState;
}

export const SocialDownloadOptions: React.FC<SocialDownloadOptionsProps> = ({
  metadata,
  activeDownloadingId,
  downloadResult,
  copiedCaption,
  onCopyCaption,
  onDirectDownload,
  onClear,
  gate,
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
      <div className="flex flex-wrap items-center gap-2 mb-2.5 sm:mb-3">
        <span className="px-2.5 sm:px-3 py-1 rounded-full text-[11px] sm:text-xs font-bold uppercase tracking-wider bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-800">
          {metadata.platform}
        </span>
        <span className="px-2.5 sm:px-3 py-1 rounded-full text-[11px] sm:text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" /> Public Access Verified
        </span>
      </div>

      {/* Author Info */}
      <div className="flex items-center gap-2.5 mb-3">
        <div className="w-8 h-8 rounded-full bg-brand-600 flex items-center justify-center text-xs font-bold text-white shadow-sm flex-shrink-0">
          {metadata.author ? metadata.author[0].toUpperCase() : 'U'}
        </div>
        <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
          {metadata.author || 'Content Creator'}
        </span>
      </div>

      {/* Title / Caption */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-3 sm:p-4 border border-slate-200 dark:border-slate-800 mb-4 sm:mb-5 relative group shadow-2xs">
        <p className="text-slate-800 dark:text-slate-200 text-xs sm:text-sm line-clamp-3 leading-relaxed font-medium">
          {metadata.title || 'Public Media'}
        </p>
        {metadata.title && (
          <button
            type="button"
            onClick={onCopyCaption}
            className="mt-2 text-xs text-brand-600 dark:text-brand-400 hover:text-brand-700 font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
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
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <span className="text-[11px] sm:text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5 sm:gap-2">
            {gate?.isSubscriptionLocked ? (
              <Lock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-600 shrink-0" />
            ) : (
              <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-brand-600 shrink-0" />
            )}
            <span>Choose Download Format</span>
          </span>
          <span className="text-[11px] sm:text-xs font-mono text-slate-600 dark:text-slate-300 font-semibold bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 rounded-full border border-slate-200 dark:border-slate-700 whitespace-nowrap shrink-0">
            {metadata.options.length} Options Available
          </span>
        </div>

        {gate?.isSubscriptionLocked && (
          <div className="mb-3">
            <SubscriptionDownloadGate gate={gate} actionLabel="downloading analyzed social media files">
              <span />
            </SubscriptionDownloadGate>
          </div>
        )}

        {/* Responsive Format Cards: clean 2-line mobile rows & single-line aligned desktop studio rows */}
        <div className="flex flex-col gap-2 sm:gap-2.5">
          {metadata.options.map((opt, idx) => {
            const isDownloading = activeDownloadingId === opt.id;
            const isVideo = opt.media_type === 'video';
            const isAudio = opt.media_type === 'audio';
            const isPrimaryVideo = isVideo && idx === 0;

            const qualityLower = (opt.quality || '').toLowerCase();
            const qualityBadge = isVideo
              ? qualityLower.includes('1080')
                ? '1080p HD'
                : qualityLower.includes('720')
                ? qualityLower.includes('sd')
                  ? '720p SD'
                  : '720p HD'
                : 'HD'
              : isAudio
              ? 'AUDIO'
              : 'IMAGE';

            // Clean concise non-repeating title: strip 'Download ' prefix and redundant '(1080p MP4)'/'(MP3)' suffix
            const rawTrimmed = (opt.label || '').replace(/^Download\s+/i, '').trim();
            const baseTitle = rawTrimmed.replace(/\s*\([^)]*\)\s*$/i, '').trim();
            const cleanTitle =
              !baseTitle || /^video$/i.test(baseTitle)
                ? isVideo
                  ? qualityLower.includes('1080')
                    ? 'HD Video'
                    : qualityLower.includes('720')
                    ? 'Standard Video'
                    : 'Video'
                  : 'Video File'
                : /^audio$/i.test(baseTitle)
                ? 'Audio Track'
                : /^cover$/i.test(baseTitle)
                ? 'Cover Photo'
                : baseTitle;

            const fmtCode = (opt.format || (isVideo ? 'MP4' : isAudio ? 'MP3' : 'JPG')).toUpperCase();
            const rawQuality = (opt.quality || '').trim();
            const isDuplicateMeta =
              !rawQuality || rawQuality.toLowerCase() === qualityBadge.toLowerCase();

            const cardClass = isPrimaryVideo
              ? 'bg-gradient-to-r from-brand-50/85 via-white to-white dark:from-brand-950/35 dark:via-slate-900 dark:to-slate-900 border-brand-200/90 dark:border-brand-800/70 hover:border-brand-400 shadow-xs'
              : 'bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-800 hover:border-brand-300 dark:hover:border-slate-700 shadow-2xs';

            const iconWrapClass = isPrimaryVideo
              ? 'bg-brand-600 text-white border-brand-500/30 shadow-xs'
              : isVideo
              ? 'bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-300 border-brand-200/90 dark:border-brand-800/60'
              : isAudio
              ? 'bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-300 border-purple-200/90 dark:border-purple-800/60'
              : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-300 border-emerald-200/90 dark:border-emerald-800/60';

            const badgeClass = isVideo
              ? 'bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 border-brand-200/80 dark:border-brand-800/60'
              : isAudio
              ? 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border-purple-200/80 dark:border-purple-800/60'
              : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/60';

            const ctaClass = isPrimaryVideo
              ? 'bg-brand-600 hover:bg-brand-700 text-white border-brand-600 shadow-sm shadow-brand-600/20'
              : isVideo
              ? 'bg-brand-50 hover:bg-brand-600 text-brand-700 hover:text-white dark:bg-brand-950/50 dark:text-brand-300 border-brand-200 dark:border-brand-800'
              : 'bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white border-slate-900 dark:border-slate-700';

            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onDirectDownload(opt)}
                disabled={Boolean(activeDownloadingId)}
                className={`w-full px-3 py-2.5 sm:px-4 sm:py-3 rounded-xl sm:rounded-2xl border flex items-center justify-between gap-2.5 sm:gap-3.5 transition-all duration-200 hover:shadow-md active:scale-[0.99] group text-left cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${cardClass}`}
              >
                {/* Left: Media Icon */}
                <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl border flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 ${iconWrapClass}`}>
                  {isVideo ? (
                    <Film className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                  ) : isAudio ? (
                    <Music className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                  ) : (
                    <ImageIcon className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                  )}
                </div>

                {/* Middle: Title + Quality Badge (Line 1) and Non-Repeating Format Meta (Line 2) */}
                <div className="min-w-0 flex-1 flex flex-col justify-center gap-0.5">
                  <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                    <span className="font-bold text-[13px] sm:text-sm text-slate-900 dark:text-white leading-snug truncate min-w-0">
                      {cleanTitle}
                    </span>
                    <span className={`inline-flex items-center justify-center px-1.5 sm:px-2 py-0.5 rounded-md text-[9px] sm:text-[10px] font-mono font-extrabold uppercase tracking-wider border whitespace-nowrap shrink-0 ${badgeClass}`}>
                      {qualityBadge}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-medium leading-tight min-w-0">
                    <span className="uppercase font-mono font-bold tracking-wider text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0">
                      {fmtCode}
                    </span>
                    {!isDuplicateMeta && (
                      <>
                        <span className="text-slate-300 dark:text-slate-600 shrink-0">•</span>
                        <span className="truncate min-w-0">{rawQuality}</span>
                      </>
                    )}
                    {isDuplicateMeta && (
                      <>
                        <span className="text-slate-300 dark:text-slate-600 shrink-0">•</span>
                        <span className="truncate min-w-0">
                          {isVideo ? 'Ready for Playback' : isAudio ? 'High Bitrate' : 'Full Resolution'}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {/* Right: Compact Size Pill + Download CTA (stacked cleanly on mobile, inline row on sm+/PC) */}
                <div className="flex flex-col sm:flex-row items-end sm:items-center gap-1 sm:gap-2.5 shrink-0">
                  {opt.file_size_approx && (
                    <span className="whitespace-nowrap font-mono font-bold text-[10px] sm:text-xs text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-md sm:rounded-lg border border-slate-200/90 dark:border-slate-700 shrink-0">
                      ~{formatBytes(opt.file_size_approx)}
                    </span>
                  )}

                  <div className={`w-8 h-8 sm:w-auto sm:h-9 sm:px-3.5 rounded-lg sm:rounded-xl border flex items-center justify-center gap-1.5 shrink-0 transition-all text-xs font-bold ${ctaClass}`}>
                    {isDownloading ? (
                      <RefreshCw className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4 group-hover:translate-y-0.5 transition-transform" />
                    )}
                    <span className="hidden sm:inline whitespace-nowrap">
                      {isDownloading ? 'Saving...' : 'Download'}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Quick Reset & External Link */}
        <div className="mt-5 pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-4">
          <button
            type="button"
            onClick={onClear}
            className="text-xs sm:text-sm text-slate-700 hover:text-slate-950 bg-slate-100 hover:bg-slate-200/80 px-3.5 py-2 rounded-xl transition-all flex items-center justify-center gap-2 font-semibold shadow-2xs active:scale-[0.98] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-slate-600" />
            <span>Download Another Video</span>
          </button>

          <a
            href={metadata.source_url}
            target="_blank"
            rel="noreferrer"
            className="text-xs sm:text-sm text-brand-700 hover:text-brand-800 bg-brand-50 hover:bg-brand-100/80 border border-brand-200/70 px-3.5 py-2 rounded-xl transition-all flex items-center justify-center gap-1.5 font-bold shadow-2xs active:scale-[0.98]"
          >
            <span>View on {metadata.platform ? metadata.platform.charAt(0).toUpperCase() + metadata.platform.slice(1) : 'Source'}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        {/* Download Ready Banner */}
        {downloadResult && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-4 p-3.5 sm:p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 sm:gap-3 shadow-md"
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
              <div className="min-w-0">
                <p className="font-bold text-slate-900 truncate">{downloadResult.filename}</p>
                <p className="text-xs text-emerald-700 font-mono font-medium">
                  Downloaded ({formatBytes(downloadResult.file_size)})
                </p>
              </div>
            </div>

            <a
              href={getDownloadUrlWithToken(downloadResult.download_url, downloadResult.filename)}
              download={downloadResult.filename}
              className="w-full sm:w-auto justify-center px-3.5 py-2 sm:py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex-shrink-0 flex items-center gap-1.5 shadow-md"
            >
              <Download className="w-3.5 h-3.5" /> Save Again
            </a>
          </motion.div>
        )}
      </div>
    </div>
  );
};
