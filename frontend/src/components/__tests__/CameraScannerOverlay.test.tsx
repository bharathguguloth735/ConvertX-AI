import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CameraScannerOverlay } from '../common/CameraScannerOverlay';
import type { DetectionResult, QuadCorners } from '@/utils/documentScanner';

const alignedCorners: QuadCorners = [
  { x: 0.2, y: 0.2 },
  { x: 0.8, y: 0.2 },
  { x: 0.8, y: 0.8 },
  { x: 0.2, y: 0.8 },
];

const alignedDetection: DetectionResult = {
  detected: true,
  confidence: 0.94,
  corners: alignedCorners,
  bounds: { x: 0.2, y: 0.2, width: 0.6, height: 0.6 },
  areaRatio: 0.36,
  skewDeg: 1.5,
  alignmentIssue: 'none',
  guidanceText: 'Item aligned — Hold steady',
};

describe('CameraScannerOverlay', () => {
  it('renders live quadrilateral SVG overlay and auto-capture progress when aligned and steady', () => {
    const { container } = render(
      <div className="relative w-96 h-72">
        <CameraScannerOverlay
          detection={alignedDetection}
          corners={alignedCorners}
          videoSize={{ width: 1280, height: 720 }}
          isSteady={true}
          stabilityProgress={0.75}
          autoCaptureEnabled={true}
          autoAlignEnabled={true}
          awaitingNewItem={false}
          shutterFlash={true}
        />
      </div>
    );

    expect(screen.getByTestId('camera-shutter-flash')).toBeInTheDocument();
    expect(screen.getByTestId('scanner-top-guidance')).toHaveTextContent('Item detected • Auto-aligned');
    expect(screen.getByTestId('scanner-bottom-guidance')).toHaveTextContent('Auto-capturing 75%');
    expect(container.querySelector('svg polygon')).not.toBeNull();
  });

  it('renders awaiting-next-item state and triggers Scan Again reset callback', () => {
    const onReset = vi.fn();
    render(
      <div className="relative w-96 h-72">
        <CameraScannerOverlay
          detection={alignedDetection}
          corners={alignedCorners}
          videoSize={{ width: 1280, height: 720 }}
          isSteady={true}
          stabilityProgress={0}
          autoCaptureEnabled={true}
          autoAlignEnabled={true}
          awaitingNewItem={true}
          onResetCaptureLock={onReset}
        />
      </div>
    );

    expect(screen.getByTestId('scanner-top-guidance')).toHaveTextContent('Captured • Show next item');
    fireEvent.click(screen.getByRole('button', { name: /Scan Again/i }));
    expect(onReset).toHaveBeenCalledOnce();
  });
});
