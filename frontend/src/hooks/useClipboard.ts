import { useState, useCallback } from 'react';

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

  const copy = useCallback(
    async (text: string): Promise<boolean> => {
      if (!navigator?.clipboard) {
        setHasCopied(false);
        return false;
      }

      try {
        await navigator.clipboard.writeText(text);
        setHasCopied(true);

        if (resetTimeout > 0) {
          setTimeout(() => {
            setHasCopied(false);
          }, resetTimeout);
        }
        return true;
      } catch {
        setHasCopied(false);
        return false;
      }
    },
    [resetTimeout]
  );

  const reset = useCallback(() => {
    setHasCopied(false);
  }, []);

  return { hasCopied, copy, reset };
}
