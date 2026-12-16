import { useState, useCallback, useRef, useEffect } from 'react';
import toast from 'react-hot-toast';
import { copyTextToClipboard } from '@/utils/clipboard';
import {
  getCachedShareableDownloadUrl,
  resolveShareableDownloadUrl,
  ShareableLinkOptions,
} from '@/utils/shareLink';

export interface UseCopyDownloadLinkResult {
  isCopied: boolean;
  isCopyingLink: boolean;
  readyShareUrl: string | null;
  copyDownloadLink: (options: ShareableLinkOptions) => Promise<string | null>;
  resetCopyState: () => void;
}

export function useCopyDownloadLink(copiedMessage = 'Download link copied!'): UseCopyDownloadLinkResult {
  const [isCopied, setIsCopied] = useState(false);
  const [isCopyingLink, setIsCopyingLink] = useState(false);
  const [readyShareUrl, setReadyShareUrl] = useState<string | null>(null);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (resetTimerRef.current !== null) {
      clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  const markCopied = useCallback(
    (url: string) => {
      clearTimer();
      setIsCopied(true);
      setReadyShareUrl(null);
      resetTimerRef.current = setTimeout(() => {
        setIsCopied(false);
        resetTimerRef.current = null;
      }, 2000);
      toast.success(copiedMessage);
      return url;
    },
    [clearTimer, copiedMessage]
  );

  const resetCopyState = useCallback(() => {
    clearTimer();
    setIsCopied(false);
    setIsCopyingLink(false);
    setReadyShareUrl(null);
  }, [clearTimer]);

  const copyDownloadLink = useCallback(
    async (options: ShareableLinkOptions): Promise<string | null> => {
      if (!options?.downloadUrl) return null;

      // Fast synchronous-friendly path when link was already resolved/cached
      const cached = getCachedShareableDownloadUrl(options);
      if (cached) {
        const ok = await copyTextToClipboard(cached);
        if (ok) {
          return markCopied(cached);
        }
        setReadyShareUrl(cached);
        toast.error('Please copy the link shown below.');
        return cached;
      }

      setIsCopyingLink(true);
      try {
        const shareUrl = await resolveShareableDownloadUrl(options);
        const ok = await copyTextToClipboard(shareUrl);
        if (ok) {
          return markCopied(shareUrl);
        }
        // Store resolved link so a second tap (or manual copy) succeeds without network wait
        setReadyShareUrl(shareUrl);
        toast.error('Share link ready — tap Copy Link again to copy.');
        return shareUrl;
      } catch {
        toast.error('Unable to create shareable link right now. Try downloading directly.');
        return null;
      } finally {
        setIsCopyingLink(false);
      }
    },
    [markCopied]
  );

  return { isCopied, isCopyingLink, readyShareUrl, copyDownloadLink, resetCopyState };
}
