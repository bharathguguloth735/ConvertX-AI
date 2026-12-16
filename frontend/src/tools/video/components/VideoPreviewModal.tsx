import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Video, ExternalLink, ChevronLeft, ChevronRight } from 'lucide-react';
import toast from 'react-hot-toast';

/**
 * Open a local video File or processed video download URL in a dedicated browser tab.
 */
export function openVideoSourceInNewTab(source: File | string): void {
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

export interface VideoPreviewModalProps {
  isOpen: boolean;
  title: string;
  previewUrl: string | null;
  badgeText?: string;
  sizeBytes?: number | null;
  subtitle?: string;
  currentIndex?: number;
  totalCount?: number;
  onPrev?: () => void;
  onNext?: () => void;
  onOpenInNewTab: () => void;
  onClose: () => void;
}

/**
 * Body-portaled verification modal for inspecting uploaded or processed videos.
 */
export const VideoPreviewModal: React.FC<VideoPreviewModalProps> = ({
  isOpen,
  title,
  previewUrl,
  badgeText,
  sizeBytes,
  subtitle = 'Video Verification',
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
      aria-label={`Video Preview: ${title}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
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
                {badgeText && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 shrink-0">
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
                {subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenInNewTab}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title="Open video in a dedicated browser tab"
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

        {/* Video Stage */}
        <div className="p-3 sm:p-4 bg-slate-950 flex-1 min-h-0 flex items-center justify-center">
          {previewUrl ? (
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
                <span>Previous Clip</span>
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
                <span>Next Clip</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Inspect video playback and audio before processing or downloading.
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

export default VideoPreviewModal;
