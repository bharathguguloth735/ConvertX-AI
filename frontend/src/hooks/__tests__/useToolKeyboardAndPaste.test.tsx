import React, { useState } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import toast from 'react-hot-toast';
import {
  useToolKeyboardAndPaste,
  extractClipboardFiles,
  matchesAcceptedFile,
  normalizeClipboardFile,
} from '../useToolKeyboardAndPaste';

interface HarnessProps {
  acceptExtensions?: string[];
  multiple?: boolean;
  canSubmit?: boolean;
  canEscape?: boolean;
  disabled?: boolean;
  onPasteFiles?: (files: File[]) => void;
  onPasteText?: (text: string) => void;
  onSubmit?: () => void;
  onEscape?: () => void;
}

const ShortcutHarness: React.FC<HarnessProps> = ({
  acceptExtensions = ['pdf', 'png'],
  multiple = true,
  canSubmit = true,
  canEscape = true,
  disabled = false,
  onPasteFiles,
  onPasteText,
  onSubmit,
  onEscape,
}) => {
  const [counter, setCounter] = useState(0);

  useToolKeyboardAndPaste({
    acceptExtensions,
    multiple,
    canSubmit,
    canEscape,
    disabled,
    onPasteFiles,
    onPasteText,
    onSubmit: onSubmit ? () => onSubmit() : undefined,
    onEscape: onEscape ? () => onEscape() : undefined,
    pasteToastLabel: 'Test Tool',
  });

  return (
    <div>
      <header>
        <input aria-label="Navbar Search" />
      </header>
      <div id="file-drop-zone" tabIndex={0}>
        Empty Dropzone
      </div>
      <div id="active-file-stage" tabIndex={0}>
        Loaded File Stage
      </div>
      <input aria-label="Tool Option Input" />
      <input aria-label="Page Jumper" data-no-tool-submit="true" />
      <textarea aria-label="Multiline Notes" />
      <button type="button" onClick={() => setCounter((c) => c + 1)}>
        Action Button {counter}
      </button>
      <a href="/tools">Tools Link</a>
      <div role="dialog" aria-modal="true">
        <input aria-label="Modal Input" />
      </div>
    </div>
  );
};

function dispatchPasteEvent(
  target: EventTarget,
  opts: { files?: File[]; items?: Array<{ kind: string; file: File | null }>; text?: string }
) {
  const evt = new Event('paste', { bubbles: true, cancelable: true }) as unknown as ClipboardEvent;
  const filesList = (opts.files || []) as unknown as FileList;
  const itemsList = (opts.items || []).map((it) => ({
    kind: it.kind,
    type: it.file?.type || '',
    getAsFile: () => it.file,
  })) as unknown as DataTransferItemList;

  Object.defineProperty(evt, 'clipboardData', {
    value: {
      files: filesList,
      items: itemsList,
      getData: (type: string) => (type === 'text/plain' ? opts.text || '' : ''),
    },
  });
  target.dispatchEvent(evt);
  return evt;
}

describe('useToolKeyboardAndPaste and clipboard helpers', () => {
  let successSpy: { mockRestore: () => void } | null = null;
  let errorSpy: { mockRestore: () => void } | null = null;

  beforeEach(() => {
    successSpy = vi.spyOn(toast, 'success').mockImplementation(() => '');
    errorSpy = vi.spyOn(toast, 'error').mockImplementation(() => '');
  });

  afterEach(() => {
    successSpy?.mockRestore();
    errorSpy?.mockRestore();
    successSpy = null;
    errorSpy = null;
  });

  it('normalizes unnamed clipboard image blobs with png extension', () => {
    const raw = new File([new Uint8Array([1, 2, 3])], '', { type: 'image/png' });
    const normalized = normalizeClipboardFile(raw, 0);
    expect(normalized.name).toBe('clipboard_image_1.png');
  });

  it('matches accepted extensions and wildcard categories accurately', () => {
    const pdf = new File(['%PDF'], 'doc.pdf', { type: 'application/pdf' });
    const png = new File(['png'], 'shot.png', { type: 'image/png' });
    const mp3 = new File(['mp3'], 'track.mp3', { type: 'audio/mpeg' });

    expect(matchesAcceptedFile(pdf, ['pdf'])).toBe(true);
    expect(matchesAcceptedFile(png, ['image/*'])).toBe(true);
    expect(matchesAcceptedFile(mp3, ['pdf', 'image/*'])).toBe(false);
  });

  it('extracts deduplicated files from both clipboardData.files and clipboardData.items', () => {
    const doc = new File(['a'], 'report.pdf', { type: 'application/pdf' });
    const img = new File(['b'], 'snap.png', { type: 'image/png' });

    const evt = new Event('paste') as unknown as ClipboardEvent;
    Object.defineProperty(evt, 'clipboardData', {
      value: {
        files: [doc],
        items: [
          { kind: 'file', getAsFile: () => doc },
          { kind: 'file', getAsFile: () => img },
        ],
      },
    });

    const extracted = extractClipboardFiles(evt);
    expect(extracted).toHaveLength(2);
    expect(extracted.map((f) => f.name)).toEqual(['report.pdf', 'snap.png']);
  });

  it('pastes supported files via Ctrl+V from clipboardData.files or items and shows error for unsupported files', () => {
    const onPasteFiles = vi.fn();
    render(<ShortcutHarness acceptExtensions={['pdf', 'png']} onPasteFiles={onPasteFiles} />);

    const pdf = new File(['pdf-bytes'], 'invoice.pdf', { type: 'application/pdf' });
    dispatchPasteEvent(window, { files: [pdf] });
    expect(onPasteFiles).toHaveBeenCalledTimes(1);
    expect(onPasteFiles.mock.calls[0][0][0].name).toBe('invoice.pdf');

    const exe = new File(['bad'], 'setup.exe', { type: 'application/octet-stream' });
    dispatchPasteEvent(window, { items: [{ kind: 'file', file: exe }] });
    expect(onPasteFiles).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalled();
  });

  it('pastes plain text only when target is not an editable input', () => {
    const onPasteText = vi.fn();
    render(<ShortcutHarness onPasteText={onPasteText} />);

    const optionInput = screen.getByLabelText('Tool Option Input');
    dispatchPasteEvent(optionInput, { text: 'my_custom_name' });
    expect(onPasteText).not.toHaveBeenCalled();

    dispatchPasteEvent(document.body, { text: 'https://example.com/reel/123' });
    expect(onPasteText).toHaveBeenCalledWith('https://example.com/reel/123');
  });

  it('handles Enter and Ctrl+Enter cleanly across tool inputs, stage, buttons, navbar, modals, and textareas', () => {
    const onSubmit = vi.fn();
    const onEscape = vi.fn();
    render(<ShortcutHarness canSubmit={true} canEscape={true} onSubmit={onSubmit} onEscape={onEscape} />);

    // 1. Loaded file stage Enter triggers submit
    fireEvent.keyDown(document.getElementById('active-file-stage')!, { key: 'Enter' });
    expect(onSubmit).toHaveBeenCalledTimes(1);

    // 2. Single-line tool option input Enter triggers submit
    fireEvent.keyDown(screen.getByLabelText('Tool Option Input'), { key: 'Enter' });
    expect(onSubmit).toHaveBeenCalledTimes(2);

    // 3. Empty dropzone, Page Jumper opt-out, buttons, links, navbar search, and modals do NOT trigger tool submit
    fireEvent.keyDown(document.getElementById('file-drop-zone')!, { key: 'Enter' });
    fireEvent.keyDown(screen.getByLabelText('Page Jumper'), { key: 'Enter' });
    fireEvent.keyDown(screen.getByRole('button', { name: /Action Button/i }), { key: 'Enter' });
    fireEvent.keyDown(screen.getByRole('link', { name: 'Tools Link' }), { key: 'Enter' });
    fireEvent.keyDown(screen.getByLabelText('Navbar Search'), { key: 'Enter' });
    fireEvent.keyDown(screen.getByLabelText('Modal Input'), { key: 'Enter' });
    expect(onSubmit).toHaveBeenCalledTimes(2);

    // 4. Textarea ignores plain Enter (allows newline) but submits on Ctrl+Enter
    const textarea = screen.getByLabelText('Multiline Notes');
    fireEvent.keyDown(textarea, { key: 'Enter' });
    expect(onSubmit).toHaveBeenCalledTimes(2);
    fireEvent.keyDown(textarea, { key: 'Enter', ctrlKey: true });
    expect(onSubmit).toHaveBeenCalledTimes(3);

    // 5. Escape resets when outside modals
    fireEvent.keyDown(screen.getByLabelText('Modal Input'), { key: 'Escape' });
    expect(onEscape).toHaveBeenCalledTimes(0);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(onEscape).toHaveBeenCalledTimes(1);
  });

  it('always calls the latest onSubmit callback without stale closures', () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = render(<ShortcutHarness canSubmit={true} onSubmit={first} />);
    rerender(<ShortcutHarness canSubmit={true} onSubmit={second} />);

    fireEvent.keyDown(document.body, { key: 'Enter' });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });
});
