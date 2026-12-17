import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useAutoCameraScanner } from '../useAutoCameraScanner';

function buildFrameBytes(
  width: number,
  height: number,
  bg: [number, number, number],
  itemRect?: { x0: number; y0: number; x1: number; y1: number; fg: [number, number, number] }
) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = (y * width + x) * 4;
      const inItem =
        itemRect &&
        x >= itemRect.x0 &&
        x <= itemRect.x1 &&
        y >= itemRect.y0 &&
        y <= itemRect.y1;
      const c = inItem ? itemRect.fg : bg;
      data[p] = c[0];
      data[p + 1] = c[1];
      data[p + 2] = c[2];
      data[p + 3] = 255;
    }
  }
  return { data, width, height } as ImageData;
}

describe('useAutoCameraScanner', () => {
  const originalCreateElement = document.createElement.bind(document);

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('detects a steady aligned item and auto-captures, then waits for scene swap', async () => {
    let activeFrame = buildFrameBytes(160, 120, [25, 28, 34], {
      x0: 36,
      y0: 20,
      x1: 124,
      y1: 100,
      fg: [242, 244, 248],
    });

    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const el = originalCreateElement(tagName);
      if (tagName === 'canvas') {
        const fakeCanvas = el as HTMLCanvasElement;
        (fakeCanvas as any).getContext = () => ({
          drawImage: vi.fn(),
          getImageData: (_x: number, _y: number, w: number, h: number) =>
            w === 160 ? activeFrame : buildFrameBytes(w, h, [25, 28, 34]),
          putImageData: vi.fn(),
        });
        (fakeCanvas as any).toDataURL = () => 'data:image/jpeg;base64,aligned';
        (fakeCanvas as any).toBlob = (cb: (b: Blob) => void) =>
          cb(new Blob(['aligned-bytes'], { type: 'image/jpeg' }));
      }
      return el;
    });

    const onCapture = vi.fn();
    const fakeVideo = {
      readyState: 4,
      videoWidth: 1280,
      videoHeight: 720,
    } as HTMLVideoElement;
    const videoRef = { current: fakeVideo };

    const { result } = renderHook(() =>
      useAutoCameraScanner({
        videoRef,
        isActive: true,
        autoCaptureEnabled: true,
        autoAlignEnabled: true,
        onCapture,
      })
    );

    // Advance enough ticks for 7+ steady aligned frames
    for (let i = 0; i < 10; i++) {
      await act(async () => {
        vi.advanceTimersByTime(115);
      });
    }

    expect(result.current.detection.detected).toBe(true);
    expect(result.current.detection.alignmentIssue).toBe('none');
    expect(onCapture).toHaveBeenCalledTimes(1);
    expect(onCapture.mock.calls[0][1]).toBe(true);
    expect(onCapture.mock.calls[0][0].wasAligned).toBe(true);
    expect(result.current.awaitingNewItem).toBe(true);

    // Stationary item should NOT trigger duplicate captures
    for (let i = 0; i < 15; i++) {
      await act(async () => {
        vi.advanceTimersByTime(115);
      });
    }
    expect(onCapture).toHaveBeenCalledTimes(1);

    // Swap scene cleanly -> clears awaitingNewItem lock
    activeFrame = buildFrameBytes(160, 120, [240, 240, 240]);
    await act(async () => {
      vi.advanceTimersByTime(150);
    });
    expect(result.current.awaitingNewItem).toBe(false);
  });

  it('supports manualCapture using the active camera stream', async () => {
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const el = originalCreateElement(tagName);
      if (tagName === 'canvas') {
        const fakeCanvas = el as HTMLCanvasElement;
        (fakeCanvas as any).getContext = () => ({
          drawImage: vi.fn(),
          getImageData: (_x: number, _y: number, w: number, h: number) =>
            buildFrameBytes(w, h, [20, 20, 20]),
          putImageData: vi.fn(),
        });
        (fakeCanvas as any).toDataURL = () => 'data:image/jpeg;base64,manual';
        (fakeCanvas as any).toBlob = (cb: (b: Blob) => void) =>
          cb(new Blob(['manual-bytes'], { type: 'image/jpeg' }));
      }
      return el;
    });

    const onCapture = vi.fn();
    const videoRef = {
      current: { readyState: 4, videoWidth: 1280, videoHeight: 720 } as HTMLVideoElement,
    };

    const { result } = renderHook(() =>
      useAutoCameraScanner({
        videoRef,
        isActive: false,
        autoCaptureEnabled: false,
        autoAlignEnabled: true,
        onCapture,
      })
    );

    await act(async () => {
      const res = await result.current.manualCapture();
      expect(res?.dataUrl).toBe('data:image/jpeg;base64,manual');
    });
    expect(onCapture).toHaveBeenCalledTimes(1);
    expect(onCapture.mock.calls[0][1]).toBe(false);
  });

  it('locks onto a newly aligned document and auto-captures in well under 400ms', async () => {
    const activeFrame = buildFrameBytes(160, 120, [30, 32, 36], {
      x0: 36,
      y0: 20,
      x1: 124,
      y1: 100,
      fg: [240, 242, 245],
    });

    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const el = originalCreateElement(tagName);
      if (tagName === 'canvas') {
        const fakeCanvas = el as HTMLCanvasElement;
        (fakeCanvas as any).getContext = () => ({
          drawImage: vi.fn(),
          getImageData: (_x: number, _y: number, w: number, h: number) =>
            w === 160 ? activeFrame : buildFrameBytes(w, h, [30, 32, 36]),
          putImageData: vi.fn(),
        });
        (fakeCanvas as any).toDataURL = () => 'data:image/jpeg;base64,fast-auto';
        (fakeCanvas as any).toBlob = (cb: (b: Blob) => void) =>
          cb(new Blob(['fast-bytes'], { type: 'image/jpeg' }));
      }
      return el;
    });

    const onCapture = vi.fn();
    const videoRef = {
      current: { readyState: 4, videoWidth: 1280, videoHeight: 720 } as HTMLVideoElement,
    };

    renderHook(() =>
      useAutoCameraScanner({
        videoRef,
        isActive: true,
        autoCaptureEnabled: true,
        autoAlignEnabled: true,
        onCapture,
      })
    );

    // 250ms total simulated time is enough for fast lock & capture
    for (let i = 0; i < 4; i++) {
      await act(async () => {
        vi.advanceTimersByTime(60);
      });
    }

    expect(onCapture).toHaveBeenCalledTimes(1);
    expect(onCapture.mock.calls[0][1]).toBe(true);
  });
});
