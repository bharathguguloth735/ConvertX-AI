import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useClipboard } from '../useClipboard';

describe('useClipboard hook', () => {
  let writeTextMock: any;

  beforeEach(() => {
    vi.useFakeTimers();
    writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: {
        writeText: writeTextMock,
      },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('initializes with hasCopied as false', () => {
    const { result } = renderHook(() => useClipboard());
    expect(result.current.hasCopied).toBe(false);
  });

  it('copies text to clipboard and sets hasCopied to true', async () => {
    const { result } = renderHook(() => useClipboard());

    let success: boolean = false;
    await act(async () => {
      success = await result.current.copy('https://convertxai.ai/tools/pdf-merge');
    });

    expect(success).toBe(true);
    expect(writeTextMock).toHaveBeenCalledWith('https://convertxai.ai/tools/pdf-merge');
    expect(result.current.hasCopied).toBe(true);
  });

  it('automatically resets hasCopied to false after configured resetTimeout', async () => {
    const { result } = renderHook(() => useClipboard({ resetTimeout: 1500 }));

    await act(async () => {
      await result.current.copy('sample-ocr-extracted-text');
    });
    expect(result.current.hasCopied).toBe(true);

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.hasCopied).toBe(true);

    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(result.current.hasCopied).toBe(false);
  });

  it('allows manual reset of hasCopied state', async () => {
    const { result } = renderHook(() => useClipboard());

    await act(async () => {
      await result.current.copy('text');
    });
    expect(result.current.hasCopied).toBe(true);

    act(() => {
      result.current.reset();
    });
    expect(result.current.hasCopied).toBe(false);
  });

  it('handles clipboard failure gracefully and sets hasCopied to false', async () => {
    writeTextMock.mockRejectedValueOnce(new Error('Permission denied'));

    const { result } = renderHook(() => useClipboard());

    let success: boolean = true;
    await act(async () => {
      success = await result.current.copy('secret-token');
    });

    expect(success).toBe(false);
    expect(result.current.hasCopied).toBe(false);
  });
});
