import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Video, Music, ExternalLink, ChevronLeft, ChevronRight } from 'lucide-react';
import toast from 'react-hot-toast';

export type MediaPreviewKind = 'video' | 'audio';

const MEDIA_THEME: Record<
  MediaPreviewKind,
  {
    label: string;
    defaultSubtitle: string;
    defaultItemNoun: string;
    iconBoxClass: string;
    badgeClass: string;
    openBtnClass: string;
    footerHint: string;
  }
> = {
  video: {
    label: 'Video',
    defaultSubtitle: 'Video Verification',
    defaultItemNoun: 'Clip',
    iconBoxClass:
      'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400',
    badgeClass:
      'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800',
    openBtnClass: 'bg-brand-600 hover:bg-brand-500 text-white',
    footerHint: 'Inspect video playback and audio before processing or downloading.',
  },
  audio: {
    label: 'Audio',
    defaultSubtitle: 'Audio Verification',
    defaultItemNoun: 'Track',
    iconBoxClass:
      'bg-violet-50 dark:bg-violet-950/60 border-violet-200 dark:border-violet-800 text-violet-600 dark:text-violet-400',
    badgeClass:
      'bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800',
    openBtnClass: 'bg-brand-600 hover:bg-brand-500 text-white',
    footerHint: 'Listen and verify track audio before processing or downloading.',
  },
};

/**
 * Open a local media File or processed media download URL in a dedicated browser tab.
 */
export function openMediaSourceInNewTab(source: File | string): void {
  let targetUrl = '';
  let isEphemeralBlob = false;

  if (typeof source === 'string') {
    if (!source) return;
    targetUrl = source;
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
}

export interface MediaPreviewModalProps {
  isOpen: boolean;
  mediaType: MediaPreviewKind;
  title: string;
  previewUrl: string | null;
  badgeText?: string;
  sizeBytes?: number | null;
  subtitle?: string;
  itemNoun?: string;
  currentIndex?: number;
  totalCount?: number;
  onPrev?: () => void;
  onNext?: () => void;
  onOpenInNewTab: () => void;
  onClose: () => void;
}

/**
 * Body-portaled verification modal for inspecting uploaded or processed video and audio files.
 */
export const MediaPreviewModal: React.FC<MediaPreviewModalProps> = ({
  isOpen,
  mediaType,
  title,
  previewUrl,
  badgeText,
  sizeBytes,
  subtitle,
  itemNoun,
  currentIndex,
  totalCount,
  onPrev,
  onNext,
  onOpenInNewTab,
  onClose,
}) => {
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const theme = MEDIA_THEME[mediaType];
  const resolvedSubtitle = subtitle || theme.defaultSubtitle;
  const resolvedNoun = itemNoun || theme.defaultItemNoun;
  const hasSequenceNav =
    typeof currentIndex === 'number' &&
    typeof totalCount === 'number' &&
    totalCount > 1;
  const sizeMb =
    typeof sizeBytes === 'number' && sizeBytes > 0
      ? (sizeBytes / (1024 * 1024)).toFixed(2)
      : null;

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${theme.label} Preview: ${title}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[9999] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
    >
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col border border-slate-200 dark:border-slate-800 overflow-hidden">
        {/* Modal Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 shrink-0">
          <div className="flex items-center gap-3 min-w-0 flex-1 basis-[220px]">
            <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${theme.iconBoxClass}`}>
              {mediaType === 'video' ? <Video className="w-4 h-4" /> : <Music className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                {badgeText && (
                  <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md border shrink-0 ${theme.badgeClass}`}>
                    {badgeText}
                  </span>
                )}
                <h3
                  className="font-bold text-slate-900 dark:text-white text-sm sm:text-base truncate max-w-[200px] sm:max-w-md"
                  title={title}
                >
                  {title}
                </h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                {sizeMb ? `${sizeMb} MB • ` : ''}
                {resolvedSubtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenInNewTab}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer whitespace-nowrap shrink-0 ${theme.openBtnClass}`}
              title={`Open ${mediaType} in a dedicated browser tab`}
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              <span>Open in New Tab</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              title="Close preview (Esc)"
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Media Stage */}
        <div className="p-3 sm:p-6 bg-slate-950 flex-1 min-h-0 flex items-center justify-center">
          {previewUrl ? (
            mediaType === 'video' ? (
              <video
                key={previewUrl}
                controls
                autoPlay
                playsInline
                src={previewUrl}
                aria-label={`Video Player - ${title}`}
                className="w-full max-h-[60vh] rounded-xl bg-black shadow-2xl"
              />
            ) : (
              <div className="w-full max-w-xl bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl space-y-4 text-center">
                <div className="w-16 h-16 rounded-2xl bg-violet-500/20 text-violet-300 border border-violet-500/30 flex items-center justify-center mx-auto">
                  <Music className="w-8 h-8" />
                </div>
                <div className="min-w-0">
                  <p className="text-white font-bold text-sm truncate" title={title}>
                    {title}
                  </p>
                  {sizeMb && (
                    <p className="text-xs text-slate-400 font-mono mt-0.5">
                      {sizeMb} MB • Ready to verify
                    </p>
                  )}
                </div>
                <audio
                  key={previewUrl}
                  controls
                  autoPlay
                  src={previewUrl}
                  aria-label={`Audio Player - ${title}`}
                  className="w-full"
                />
              </div>
            )
          ) : (
            <div className="text-center p-8 text-slate-400 text-xs">
              Preview unavailable in this environment.
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-4 sm:px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3 shrink-0">
          {hasSequenceNav ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={(currentIndex ?? 0) <= 0}
                onClick={onPrev}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Previous {resolvedNoun}</span>
              </button>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 px-1">
                {(currentIndex ?? 0) + 1} / {totalCount}
              </span>
              <button
                type="button"
                disabled={(currentIndex ?? 0) >= (totalCount ?? 1) - 1}
                onClick={onNext}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Next {resolvedNoun}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {theme.footerHint}
            </span>
          )}

          <button
            type="button"
            onClick={onClose}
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
};

export default MediaPreviewModal;
