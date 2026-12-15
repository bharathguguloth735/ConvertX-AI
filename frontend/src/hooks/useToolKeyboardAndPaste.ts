import { useEffect, useRef } from 'react';
import toast from 'react-hot-toast';

export interface ClipboardFilterOptions {
  /** Allowed extensions (without leading dot, e.g. ['pdf', 'png']) or MIME prefixes ('image/', 'audio/') */
  acceptExtensions?: string[];
  /** Custom predicate to accept a pasted File */
  fileFilter?: (file: File) => boolean;
  /** Whether to return multiple pasted files (default: true) */
  multiple?: boolean;
}

const MIME_TO_DEFAULT_EXT: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/bmp': 'bmp',
  'image/tiff': 'tiff',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'audio/ogg': 'ogg',
  'audio/flac': 'flac',
  'audio/mp4': 'm4a',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'text/plain': 'txt',
  'text/markdown': 'md',
  'text/csv': 'csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
};

/** Ensure unnamed clipboard blobs (e.g., OS screenshots) carry a valid filename + extension. */
export function normalizeClipboardFile(file: File, index = 0): File {
  const trimmedName = (file.name || '').trim();
  if (trimmedName && /\.[a-z0-9]{2,5}$/i.test(trimmedName)) {
    return file;
  }
  const ext = MIME_TO_DEFAULT_EXT[(file.type || '').toLowerCase()] || 'bin';
  const base = trimmedName || (file.type?.startsWith('image/') ? `clipboard_image_${index + 1}` : `clipboard_file_${index + 1}`);
  const finalName = /\.[a-z0-9]{2,5}$/i.test(base) ? base : `${base}.${ext}`;
  try {
    return new File([file], finalName, {
      type: file.type || 'application/octet-stream',
      lastModified: file.lastModified || Date.now(),
    });
  } catch {
    return file;
  }
}

/** Check whether a File matches the given accepted extensions / MIME categories. */
export function matchesAcceptedFile(file: File, acceptExtensions?: string[]): boolean {
  if (!acceptExtensions || acceptExtensions.length === 0) return true;
  const lowerName = (file.name || '').toLowerCase();
  const lowerType = (file.type || '').toLowerCase();

  return acceptExtensions.some((raw) => {
    const token = raw.toLowerCase().replace(/^\./, '').trim();
    if (!token) return false;
    if (token === 'image/*' || token === 'image') return lowerType.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|tiff?|heic|svg)$/.test(lowerName);
    if (token === 'audio/*' || token === 'audio') return lowerType.startsWith('audio/') || /\.(mp3|wav|aac|ogg|flac|m4a|wma|opus)$/.test(lowerName);
    if (token === 'video/*' || token === 'video') return lowerType.startsWith('video/') || /\.(mp4|mov|avi|mkv|webm)$/.test(lowerName);
    if (token === 'pdf') return lowerType === 'application/pdf' || lowerName.endsWith('.pdf');
    return lowerName.endsWith(`.${token}`) || (MIME_TO_DEFAULT_EXT[lowerType] === token);
  });
}

/** Extract unique File objects from a ClipboardEvent (checking both `files` and `items`). */
export function extractClipboardFiles(e: ClipboardEvent): File[] {
  const data = e.clipboardData;
  if (!data) return [];

  const seen = new Set<string>();
  const collected: File[] = [];

  const pushUnique = (rawFile: File | null | undefined) => {
    if (!rawFile) return;
    const normalized = normalizeClipboardFile(rawFile, collected.length);
    const key = `${normalized.name}:${normalized.size}:${normalized.type}`;
    if (seen.has(key)) return;
    seen.add(key);
    collected.push(normalized);
  };

  if (data.files && data.files.length > 0) {
    for (let i = 0; i < data.files.length; i++) {
      pushUnique(data.files[i]);
    }
  }

  if (data.items && data.items.length > 0) {
    for (let i = 0; i < data.items.length; i++) {
      const item = data.items[i];
      if (item.kind === 'file') {
        pushUnique(item.getAsFile());
      }
    }
  }

  return collected;
}

function asElement(target: EventTarget | null): HTMLElement | null {
  if (!target || typeof (target as HTMLElement).closest !== 'function') {
    return null;
  }
  return target as HTMLElement;
}

function isEditableElement(el: HTMLElement | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  if (tag === 'TEXTAREA' || el.isContentEditable) return true;
  if (tag === 'INPUT') {
    const inputType = ((el as HTMLInputElement).type || 'text').toLowerCase();
    return !['button', 'submit', 'reset', 'checkbox', 'radio', 'file', 'range', 'color'].includes(inputType);
  }
  return tag === 'SELECT';
}

function isInteractiveNavigationOrButton(el: HTMLElement | null): boolean {
  if (!el) return false;
  if (el.id === 'active-file-stage') return false;
  if (
    el.closest(
      'button, a[href], summary, select, [role="menuitem"], [role="option"], [role="tab"], [role="switch"]'
    )
  ) {
    return true;
  }
  const roleButton = el.closest('[role="button"]');
  return Boolean(
    roleButton && roleButton.id !== 'file-drop-zone' && roleButton.id !== 'active-file-stage'
  );
}

function isInsideChromeOrModal(el: HTMLElement | null): boolean {
  if (!el) return false;
  return Boolean(
    el.closest('header, nav, [role="dialog"], [aria-modal="true"], [data-modal-open="true"], [data-no-tool-submit="true"]')
  );
}

export interface UseToolKeyboardAndPasteOptions {
  /** Called with accepted files pasted via Ctrl+V / Cmd+V */
  onPasteFiles?: (files: File[]) => void;
  /** Called when plain text is pasted outside an editable field */
  onPasteText?: (text: string) => void;
  /** Allowed file extensions/categories or custom predicate */
  acceptExtensions?: string[];
  fileFilter?: (file: File) => boolean;
  /** Allow pasting multiple files at once (default: true) */
  multiple?: boolean;
  /** Label shown in clipboard load toast (pass false to suppress auto toast) */
  pasteToastLabel?: string | false;
  /** Message shown if clipboard had files that did not match this tool's filter */
  unsupportedPasteMessage?: string;

  /** Primary tool action invoked when pressing Enter (or Ctrl/Cmd+Enter) */
  onSubmit?: () => void;
  /** Whether primary action can currently run */
  canSubmit?: boolean;
  /** Allow Enter inside non-excluded single-line tool inputs to submit (default: true) */
  submitOnInputEnter?: boolean;
  /** Optional Escape handler to reset or close preview/overlay */
  onEscape?: () => void;
  /** Whether Escape action can currently run */
  canEscape?: boolean;
  /** Allow Escape handler even when focus is inside a modal/preview dialog */
  allowEscapeInDialog?: boolean;
  /** Temporarily disable all listeners (e.g. when a sub-modal is open) */
  disabled?: boolean;
}

/**
 * Shared hook giving PC, Mac, and keyboard users reliable Ctrl+V / Cmd+V paste,
 * Enter / Ctrl+Enter execution, and Escape reset across every ConvertXAI tool.
 */
export function useToolKeyboardAndPaste(options: UseToolKeyboardAndPasteOptions): void {
  const optsRef = useRef(options);
  optsRef.current = options;

  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const opts = optsRef.current;
      if (opts.disabled) return;

      const target = asElement(e.target);
      if (target && target.closest('[role="dialog"], [aria-modal="true"]')) {
        return;
      }

      const rawFiles = extractClipboardFiles(e);
      if (rawFiles.length > 0 && opts.onPasteFiles) {
        const filtered = rawFiles.filter((f) => {
          if (opts.fileFilter && !opts.fileFilter(f)) return false;
          if (opts.acceptExtensions && !matchesAcceptedFile(f, opts.acceptExtensions)) return false;
          return true;
        });

        e.preventDefault();

        if (filtered.length === 0) {
          toast.error(
            opts.unsupportedPasteMessage ||
              'Clipboard file format is not supported for this tool.'
          );
          return;
        }

        const payload = opts.multiple === false ? [filtered[0]] : filtered;
        opts.onPasteFiles(payload);

        if (opts.pasteToastLabel !== false) {
          const countLabel =
            payload.length === 1
              ? `"${payload[0].name}"`
              : `${payload.length} files`;
          const suffix = opts.pasteToastLabel ? ` (${opts.pasteToastLabel})` : '';
          toast.success(`Pasted ${countLabel} from clipboard${suffix}!`);
        }
        return;
      }

      // Plain text fallback ONLY when not typing inside an input/textarea/editable element
      if (opts.onPasteText && !isEditableElement(target)) {
        const text = e.clipboardData?.getData('text/plain')?.trim();
        if (text) {
          e.preventDefault();
          opts.onPasteText(text);
        }
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const opts = optsRef.current;
      if (opts.disabled) return;

      const target = asElement(e.target);
      const hasModifier = e.ctrlKey || e.metaKey;

      if (e.key === 'Escape') {
        const insideDialog = Boolean(target?.closest('[role="dialog"], [aria-modal="true"]'));
        if (opts.onEscape && opts.canEscape && (!insideDialog || opts.allowEscapeInDialog)) {
          e.preventDefault();
          opts.onEscape();
        }
        return;
      }

      if (e.key !== 'Enter') return;
      if (!opts.onSubmit || !opts.canSubmit) return;
      if (isInsideChromeOrModal(target)) return;

      const tag = target?.tagName || '';
      const isTextarea = tag === 'TEXTAREA' || Boolean(target?.isContentEditable);
      if (isTextarea) {
        if (hasModifier) {
          e.preventDefault();
          e.stopPropagation();
          opts.onSubmit();
        }
        return;
      }

      // Let focused buttons, links, tabs, menus, and select dropdowns activate natively
      if (!hasModifier && isInteractiveNavigationOrButton(target)) {
        return;
      }

      // When an empty dropzone itself is focused, let Enter open its file browser
      if (target?.id === 'file-drop-zone' && !hasModifier) {
        return;
      }

      if (tag === 'INPUT') {
        const inputType = ((target as HTMLInputElement).type || 'text').toLowerCase();
        if (inputType === 'button' || inputType === 'submit' || inputType === 'file') {
          return;
        }
        if (opts.submitOnInputEnter === false && !hasModifier) {
          return;
        }
      }

      e.preventDefault();
      e.stopPropagation();
      opts.onSubmit();
    };

    window.addEventListener('paste', handlePaste);
    // Capture phase ensures loaded-file dropzone wrappers don't reopen file dialogs on Enter
    window.addEventListener('keydown', handleKeyDown, true);

    return () => {
      window.removeEventListener('paste', handlePaste);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, []);
}
