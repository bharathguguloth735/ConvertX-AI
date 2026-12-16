import { useState, useCallback, useRef } from 'react';
import { copyTextToClipboard } from '@/utils/clipboard';

/**
 * Options for configuring the `useClipboard` hook.
 */
export interface UseClipboardOptions {
  /**
   * Duration in milliseconds before the `hasCopied` status automatically resets to `false`.
   * Pass `0` or a negative number to disable automatic resetting.
   * @default 2000
   */
  resetTimeout?: number;
}

/**
 * Result object returned by the `useClipboard` hook.
 */
export interface UseClipboardResult {
  /**
   * Indicates whether text has been copied to the clipboard and is within the active timeout window.
   */
  hasCopied: boolean;

  /**
   * Asynchronously copies the provided string to the system clipboard.
   * Resolves to `true` if the write succeeded, or `false` if clipboard access failed or is unsupported.
   *
   * @param {string} text - The text string to write to the system clipboard.
   * @returns {Promise<boolean>} Promise that resolves to `true` on success, `false` on rejection.
   */
  copy: (text: string) => Promise<boolean>;

  /**
   * Manually resets the `hasCopied` status to `false` immediately, canceling any pending timer.
   */
  reset: () => void;
}

/**
 * `useClipboard` custom hook
 *
 * Provides a standardized, accessible interface for copying text to the user's system clipboard
 * via the asynchronous `navigator.clipboard` API, complete with temporary copy confirmation state
 * and automatic timeout cleanup.
 *
 * @example
 * ```tsx
 * const CopyButton: React.FC<{ value: string }> = ({ value }) => {
 *   const { hasCopied, copy } = useClipboard({ resetTimeout: 2500 });
 *
 *   return (
 *     <button
 *       onClick={() => copy(value)}
 *       aria-label={hasCopied ? 'Copied to clipboard' : 'Copy link'}
 *       className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-medium"
 *     >
 *       {hasCopied ? 'Copied!' : 'Copy'}
 *     </button>
 *   );
 * };
 * ```
 *
 * @param {UseClipboardOptions} [options={}] - Configuration options for clipboard behavior.
 * @returns {UseClipboardResult} State and handler functions for clipboard management.
 */
export function useClipboard(options: UseClipboardOptions = {}): UseClipboardResult {
  const { resetTimeout = 2000 } = options;
  const [hasCopied, setHasCopied] = useState<boolean>(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearPendingTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const copy = useCallback(
    async (text: string): Promise<boolean> => {
      const ok = await copyTextToClipboard(text);
      clearPendingTimer();
      setHasCopied(ok);

      if (ok && resetTimeout > 0) {
        timerRef.current = setTimeout(() => {
          setHasCopied(false);
          timerRef.current = null;
        }, resetTimeout);
      }
      return ok;
    },
    [resetTimeout, clearPendingTimer]
  );

  const reset = useCallback(() => {
    clearPendingTimer();
    setHasCopied(false);
  }, [clearPendingTimer]);

  return { hasCopied, copy, reset };
}
