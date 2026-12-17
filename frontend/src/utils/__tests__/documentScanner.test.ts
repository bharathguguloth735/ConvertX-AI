import { describe, it, expect } from 'vitest';
import {
  detectDocumentOrItem,
  computeFrameMotion,
  extractLuminance,
  smoothQuadCorners,
  maxCornerDelta,
  isConvexQuad,
  isValidItemQuad,
  computeHomography,
  rectifyQuadImageData,
  type QuadCorners,
} from '../documentScanner';

function makeImageData(
  width: number,
  height: number,
  bg: [number, number, number] = [30, 35, 45]
): ImageData {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const p = i * 4;
    data[p] = bg[0];
    data[p + 1] = bg[1];
    data[p + 2] = bg[2];
    data[p + 3] = 255;
  }
  return { data, width, height } as ImageData;
}

function drawFilledRect(
  img: ImageData,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: [number, number, number]
) {
  for (let y = Math.max(0, y0); y <= Math.min(img.height - 1, y1); y++) {
    for (let x = Math.max(0, x0); x <= Math.min(img.width - 1, x1); x++) {
      const p = (y * img.width + x) * 4;
      img.data[p] = color[0];
      img.data[p + 1] = color[1];
      img.data[p + 2] = color[2];
      img.data[p + 3] = 255;
    }
  }
}

function drawTiltedQuad(
  img: ImageData,
  cx: number,
  cy: number,
  halfW: number,
  halfH: number,
  angleRad: number,
  color: [number, number, number]
) {
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const rx = dx * cos + dy * sin;
      const ry = -dx * sin + dy * cos;
      if (Math.abs(rx) <= halfW && Math.abs(ry) <= halfH) {
        const p = (y * img.width + x) * 4;
        img.data[p] = color[0];
        img.data[p + 1] = color[1];
        img.data[p + 2] = color[2];
        img.data[p + 3] = 255;
      }
    }
  }
}

describe('documentScanner', () => {
  it('returns not_found on an empty uniform frame', () => {
    const img = makeImageData(160, 120, [220, 220, 215]);
    const det = detectDocumentOrItem(img);
    expect(det.detected).toBe(false);
    expect(det.alignmentIssue).toBe('not_found');
    expect(det.corners).toBeNull();
  });

  it('rejects a bottom-anchored person/shadow silhouette without document framing', () => {
    const img = makeImageData(160, 120, [225, 225, 220]);
    // Dark bottom silhouette hugging lower edge
    drawFilledRect(img, 95, 76, 159, 119, [35, 30, 28]);
    const det = detectDocumentOrItem(img);
    expect(det.detected).toBe(false);
  });

  it('rejects a webcam head-and-shoulders portrait silhouette in front of wall/ceiling', () => {
    const img = makeImageData(160, 120, [210, 212, 205]);
    // Centered head oval/circle + wider shoulders touching bottom border
    for (let y = 26; y < 120; y++) {
      for (let x = 0; x < 160; x++) {
        const inHead = Math.hypot(x - 84, y - 54) <= 22;
        const inShoulders = y >= 78 && Math.abs(x - 84) <= 46;
        if (inHead || inShoulders) {
          const p = (y * 160 + x) * 4;
          img.data[p] = inShoulders ? 145 : 65;
          img.data[p + 1] = inShoulders ? 130 : 48;
          img.data[p + 2] = inShoulders ? 115 : 42;
        }
      }
    }
    const det = detectDocumentOrItem(img);
    expect(det.detected).toBe(false);
    expect(det.corners).toBeNull();
  });

  it('rejects sharp pyramid/triangle quads in isValidItemQuad while allowing perspective skews', () => {
    const pyramid: QuadCorners = [
      { x: 0.48, y: 0.18 },
      { x: 0.54, y: 0.2 },
      { x: 0.85, y: 0.95 },
      { x: 0.22, y: 0.95 },
    ];
    expect(isValidItemQuad(pyramid)).toBe(false);

    const tiltedCard: QuadCorners = [
      { x: 0.22, y: 0.24 },
      { x: 0.78, y: 0.18 },
      { x: 0.82, y: 0.78 },
      { x: 0.26, y: 0.82 },
    ];
    expect(isValidItemQuad(tiltedCard)).toBe(true);
  });

  it('detects a centered bright document/card inside the frame with accurate bounds', () => {
    const img = makeImageData(160, 120, [28, 32, 40]);
    drawFilledRect(img, 36, 20, 124, 100, [242, 245, 248]);
    const det = detectDocumentOrItem(img);

    expect(det.detected).toBe(true);
    expect(det.alignmentIssue).toBe('none');
    expect(det.corners).not.toBeNull();
    expect(det.areaRatio).toBeGreaterThan(0.35);
    expect(det.confidence).toBeGreaterThan(0.75);
    expect(Math.abs(det.skewDeg)).toBeLessThan(6);
  });

  it('detects any colorful or dark foreground item on a light wall/desk', () => {
    const img = makeImageData(160, 120, [240, 240, 236]);
    drawFilledRect(img, 34, 22, 126, 98, [25, 90, 175]);
    const det = detectDocumentOrItem(img);

    expect(det.detected).toBe(true);
    expect(det.alignmentIssue).toBe('none');
    expect(det.corners).not.toBeNull();
  });

  it('flags off-center or too-small items with helpful guidance', () => {
    const smallImg = makeImageData(160, 120, [24, 24, 28]);
    drawFilledRect(smallImg, 62, 46, 96, 72, [240, 240, 240]);
    const smallDet = detectDocumentOrItem(smallImg);
    expect(smallDet.detected).toBe(true);
    expect(smallDet.alignmentIssue).toBe('too_small');

    const offCenterImg = makeImageData(160, 120, [24, 24, 28]);
    drawFilledRect(offCenterImg, 8, 12, 74, 62, [240, 240, 240]);
    const offDet = detectDocumentOrItem(offCenterImg);
    expect(offDet.detected).toBe(true);
    expect(offDet.alignmentIssue).toBe('off_center');
  });

  it('detects a tilted document/item and fits non-axis-aligned tilted corners', () => {
    const img = makeImageData(160, 120, [22, 26, 32]);
    drawTiltedQuad(img, 80, 60, 44, 30, (14 * Math.PI) / 180, [238, 240, 242]);
    const det = detectDocumentOrItem(img);

    expect(det.detected).toBe(true);
    expect(det.corners).not.toBeNull();
    expect(Math.abs(det.skewDeg)).toBeGreaterThan(4);
  });

  it('computes frame motion, smooths corners, and validates convex quads', () => {
    const f1 = extractLuminance(makeImageData(40, 30, [50, 50, 50]));
    const f2 = extractLuminance(makeImageData(40, 30, [52, 52, 52]));
    const f3 = extractLuminance(makeImageData(40, 30, [200, 200, 200]));

    expect(computeFrameMotion(f1, f2)).toBeLessThan(0.02);
    expect(computeFrameMotion(f1, f3)).toBeGreaterThan(0.4);
    expect(computeFrameMotion(null, f1)).toBe(1);

    const q1: QuadCorners = [
      { x: 0.2, y: 0.2 },
      { x: 0.8, y: 0.2 },
      { x: 0.8, y: 0.8 },
      { x: 0.2, y: 0.8 },
    ];
    const q2: QuadCorners = [
      { x: 0.3, y: 0.2 },
      { x: 0.9, y: 0.2 },
      { x: 0.9, y: 0.8 },
      { x: 0.3, y: 0.8 },
    ];
    expect(isConvexQuad(q1)).toBe(true);
    expect(maxCornerDelta(q1, q2)).toBeCloseTo(0.1, 4);
    const smoothed = smoothQuadCorners(q1, q2, 0.5)!;
    expect(smoothed[0].x).toBeCloseTo(0.25, 4);
  });

  it('rectifies and crops a tilted colored region via planar homography', () => {
    const src = makeImageData(200, 150, [20, 20, 20]);
    const cx = 100,
      cy = 75,
      hw = 50,
      hh = 35;
    const angle = (12 * Math.PI) / 180;
    drawTiltedQuad(src, cx, cy, hw, hh, angle, [210, 60, 40]);

    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const rot = (dx: number, dy: number) => ({
      x: (cx + dx * cos - dy * sin) / 200,
      y: (cy + dx * sin + dy * cos) / 150,
    });
    // Slightly inset inside tilted rectangle so bilinear interior samples pure card color
    const corners: QuadCorners = [
      rot(-hw + 3, -hh + 3),
      rot(hw - 3, -hh + 3),
      rot(hw - 3, hh - 3),
      rot(-hw + 3, hh - 3),
    ];

    const H = computeHomography(
      [
        { x: 0, y: 0 },
        { x: 99, y: 0 },
        { x: 99, y: 69 },
        { x: 0, y: 69 },
      ],
      [
        { x: 20, y: 15 },
        { x: 180, y: 15 },
        { x: 180, y: 135 },
        { x: 20, y: 135 },
      ]
    );
    expect(H).not.toBeNull();

    const out = rectifyQuadImageData(src, corners);
    expect(out.width).toBeGreaterThanOrEqual(80);
    expect(out.height).toBeGreaterThanOrEqual(60);

    // Verify center pixel of rectified upright crop has card color [210, 60, 40]
    const midIdx = (Math.floor(out.height / 2) * out.width + Math.floor(out.width / 2)) * 4;
    expect(out.data[midIdx]).toBeGreaterThan(190);
    expect(out.data[midIdx + 1]).toBeLessThan(80);
    expect(out.data[midIdx + 2]).toBeLessThan(60);
  });

  it('detects soft-contrast paper on a warm beige desk within milliseconds', () => {
    // Low-contrast cream paper [232, 230, 224] over warm light-wood desk [194, 184, 168]
    const img = makeImageData(160, 120, [194, 184, 168]);
    drawFilledRect(img, 32, 18, 128, 102, [232, 230, 224]);

    const t0 = performance.now();
    const det = detectDocumentOrItem(img);
    const elapsedMs = performance.now() - t0;

    expect(det.detected).toBe(true);
    expect(det.alignmentIssue).toBe('none');
    expect(det.corners).not.toBeNull();
    expect(elapsedMs).toBeLessThan(50);
  });

  it('detects documents cleanly despite margin clutter, bottom proximity, or window glare', () => {
    // Scene A: cluttered desk margins + large document near bottom border
    const cluttered = makeImageData(160, 120, [182, 165, 142]);
    drawFilledRect(cluttered, 0, 15, 17, 105, [40, 42, 48]);
    drawFilledRect(cluttered, 143, 20, 159, 95, [55, 50, 45]);
    drawFilledRect(cluttered, 36, 18, 124, 115, [242, 240, 236]);
    const detCluttered = detectDocumentOrItem(cluttered);
    expect(detCluttered.detected).toBe(true);
    expect(detCluttered.alignmentIssue).toBe('none');

    // Scene B: textured desk + top-left window glare + paper held at bottom
    const noisy = makeImageData(160, 120, [125, 110, 92]);
    drawFilledRect(noisy, 0, 0, 44, 29, [225, 228, 232]);
    drawFilledRect(noisy, 34, 16, 126, 102, [236, 234, 230]);
    const detNoisy = detectDocumentOrItem(noisy);
    expect(detNoisy.detected).toBe(true);
    expect(detNoisy.alignmentIssue).toBe('none');
    expect(detNoisy.areaRatio).toBeLessThan(0.7);
  });
});
