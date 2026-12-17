/**
 * ConvertXAI — Client-Side Computer Vision Document & Item Auto-Scanner
 *
 * Detects any physical document, card, receipt, notebook, or prominent object
 * inside a live camera frame, fits its 4-corner quadrilateral boundary,
 * measures frame-to-frame steadiness, and applies planar homography
 * perspective rectification + cropping so captured images are upright and clean.
 */

export interface Point2D {
  x: number;
  y: number;
}

/** Normalized 0..1 corners ordered [topLeft, topRight, bottomRight, bottomLeft] */
export type QuadCorners = [Point2D, Point2D, Point2D, Point2D];

export type AlignmentIssue =
  | 'none'
  | 'not_found'
  | 'too_small'
  | 'too_close'
  | 'off_center'
  | 'skewed';

export interface DetectionResult {
  detected: boolean;
  confidence: number;
  corners: QuadCorners | null;
  bounds: { x: number; y: number; width: number; height: number } | null;
  areaRatio: number;
  skewDeg: number;
  alignmentIssue: AlignmentIssue;
  guidanceText: string;
}

export interface AlignedCaptureResult {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
  wasAligned: boolean;
  cornersUsed: QuadCorners | null;
}

function clamp(val: number, min: number, max: number): number {
  return val < min ? min : val > max ? max : val;
}

function dist(a: Point2D, b: Point2D): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** Smoothly interpolates detected corners across consecutive frames. */
export function smoothQuadCorners(
  prev: QuadCorners | null,
  next: QuadCorners | null,
  alpha = 0.35
): QuadCorners | null {
  if (!next) return null;
  if (!prev) return next;
  return [
    { x: prev[0].x + (next[0].x - prev[0].x) * alpha, y: prev[0].y + (next[0].y - prev[0].y) * alpha },
    { x: prev[1].x + (next[1].x - prev[1].x) * alpha, y: prev[1].y + (next[1].y - prev[1].y) * alpha },
    { x: prev[2].x + (next[2].x - prev[2].x) * alpha, y: prev[2].y + (next[2].y - prev[2].y) * alpha },
    { x: prev[3].x + (next[3].x - prev[3].x) * alpha, y: prev[3].y + (next[3].y - prev[3].y) * alpha },
  ];
}

/** Maximum corner movement between two consecutive detections (normalized 0..1). */
export function maxCornerDelta(a: QuadCorners | null, b: QuadCorners | null): number {
  if (!a || !b) return 1;
  let maxD = 0;
  for (let i = 0; i < 4; i++) {
    const d = dist(a[i], b[i]);
    if (d > maxD) maxD = d;
  }
  return maxD;
}

/** Computes normalized luminance array [0..255] from RGBA ImageData. */
export function extractLuminance(imageData: ImageData): Uint8ClampedArray {
  const { data, width, height } = imageData;
  const lum = new Uint8ClampedArray(width * height);
  for (let i = 0, p = 0; i < lum.length; i++, p += 4) {
    lum[i] = (0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]) | 0;
  }
  return lum;
}

/** Computes normalized mean absolute difference [0..1] between two equal-length luminance frames. */
export function computeFrameMotion(
  prevLum: Uint8ClampedArray | null,
  currLum: Uint8ClampedArray
): number {
  if (!prevLum || prevLum.length !== currLum.length || currLum.length === 0) {
    return 1;
  }
  let sum = 0;
  // Subsample every 2nd pixel for instant execution
  let count = 0;
  for (let i = 0; i < currLum.length; i += 2) {
    sum += Math.abs(currLum[i] - prevLum[i]);
    count++;
  }
  return count > 0 ? sum / (count * 255) : 1;
}

/** Cross product of vectors AB and AC (positive when clockwise in screen coords). */
function cross2D(a: Point2D, b: Point2D, c: Point2D): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

/** Interior angle in degrees at vertex `b` for triangle `a-b-c`. */
function angleBetweenDeg(a: Point2D, b: Point2D, c: Point2D): number {
  const ux = a.x - b.x;
  const uy = a.y - b.y;
  const vx = c.x - b.x;
  const vy = c.y - b.y;
  const mag = Math.hypot(ux, uy) * Math.hypot(vx, vy);
  if (mag < 1e-6) return 0;
  const cos = clamp((ux * vx + uy * vy) / mag, -1, 1);
  return Math.acos(cos) * (180 / Math.PI);
}

/** Checks whether four corners form a convex, roughly rectangular/trapezoidal item (rejecting wedges/triangles). */
export function isValidItemQuad(q: QuadCorners): boolean {
  if (!isConvexQuad(q)) return false;

  for (let i = 0; i < 4; i++) {
    const prev = q[(i + 3) % 4];
    const cur = q[i];
    const next = q[(i + 1) % 4];
    const ang = angleBetweenDeg(prev, cur, next);
    if (ang < 52 || ang > 128) return false;
  }

  const topW = dist(q[0], q[1]);
  const botW = dist(q[3], q[2]);
  const leftH = dist(q[0], q[3]);
  const rightH = dist(q[1], q[2]);

  const minW = Math.min(topW, botW);
  const maxW = Math.max(topW, botW);
  const minH = Math.min(leftH, rightH);
  const maxH = Math.max(leftH, rightH);

  if (maxW < 0.1 || maxH < 0.1) return false;
  if (minW / maxW < 0.48 || minH / maxH < 0.48) return false;

  const aspect = ((topW + botW) / 2) / ((leftH + rightH) / 2);
  if (aspect < 0.28 || aspect > 3.6) return false;

  return true;
}

/** Measures fraction of each fitted quad edge that lies close to strong Sobel image edges. */
function measureQuadEdgeSupport(
  edges: Float32Array,
  w: number,
  h: number,
  quad: QuadCorners
): number[] {
  const samples = 14;
  const radius = 3;
  const supports: number[] = [];

  for (let s = 0; s < 4; s++) {
    const a = quad[s];
    const b = quad[(s + 1) % 4];
    let hits = 0;

    for (let k = 1; k <= samples; k++) {
      const t = k / (samples + 1);
      const px = Math.round((a.x + (b.x - a.x) * t) * w);
      const py = Math.round((a.y + (b.y - a.y) * t) * h);

      // Edge pinned tightly on image boundary has no true exterior boundary
      if (px <= 2 || px >= w - 3 || py <= 2 || py >= h - 3) {
        continue;
      }

      let found = false;
      for (let dy = -radius; dy <= radius && !found; dy++) {
        const yy = clamp(py + dy, 1, h - 2);
        for (let dx = -radius; dx <= radius; dx++) {
          const xx = clamp(px + dx, 1, w - 2);
          if (edges[yy * w + xx] >= 28) {
            found = true;
            break;
          }
        }
      }
      if (found) hits++;
    }
    supports.push(hits / samples);
  }
  return supports;
}

/** Checks whether four screen-space corners form a valid convex clockwise quadrilateral. */
export function isConvexQuad(q: QuadCorners): boolean {
  const area =
    0.5 *
    Math.abs(
      q[0].x * q[1].y -
        q[1].x * q[0].y +
        (q[1].x * q[2].y - q[2].x * q[1].y) +
        (q[2].x * q[3].y - q[3].x * q[2].y) +
        (q[3].x * q[0].y - q[0].x * q[3].y)
    );
  if (area < 0.04) return false;
  const signs = [
    cross2D(q[0], q[1], q[2]),
    cross2D(q[1], q[2], q[3]),
    cross2D(q[2], q[3], q[0]),
    cross2D(q[3], q[0], q[1]),
  ];
  const allPos = signs.every((s) => s > 0.002);
  const allNeg = signs.every((s) => s < -0.002);
  return allPos || allNeg;
}

/** Computes 3x3 smoothed luminance and Sobel edge magnitude maps. */
function computeEdgeAndSmoothMaps(
  lum: Uint8ClampedArray,
  w: number,
  h: number
): { smooth: Uint8ClampedArray; edges: Float32Array } {
  const smooth = new Uint8ClampedArray(w * h);
  const inv9 = 1 / 9;

  // Border pixels copy directly; interior uses branchless 3x3 box filter
  for (let x = 0; x < w; x++) {
    smooth[x] = lum[x];
    smooth[(h - 1) * w + x] = lum[(h - 1) * w + x];
  }
  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    const prevRow = row - w;
    const nextRow = row + w;
    smooth[row] = lum[row];
    smooth[row + w - 1] = lum[row + w - 1];
    for (let x = 1; x < w - 1; x++) {
      const sum =
        lum[prevRow + x - 1] +
        lum[prevRow + x] +
        lum[prevRow + x + 1] +
        lum[row + x - 1] +
        lum[row + x] +
        lum[row + x + 1] +
        lum[nextRow + x - 1] +
        lum[nextRow + x] +
        lum[nextRow + x + 1];
      smooth[row + x] = (sum * inv9) | 0;
    }
  }

  const edges = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    const prevRow = row - w;
    const nextRow = row + w;
    for (let x = 1; x < w - 1; x++) {
      const tl = smooth[prevRow + x - 1];
      const t = smooth[prevRow + x];
      const tr = smooth[prevRow + x + 1];
      const l = smooth[row + x - 1];
      const r = smooth[row + x + 1];
      const bl = smooth[nextRow + x - 1];
      const b = smooth[nextRow + x];
      const br = smooth[nextRow + x + 1];
      const gx = -tl + tr - 2 * l + 2 * r - bl + br;
      const gy = -tl - 2 * t - tr + bl + 2 * b + br;
      edges[row + x] = Math.abs(gx) + Math.abs(gy);
    }
  }
  return { smooth, edges };
}

/** Intersects horizontal line `y = mH*x + bH` and vertical line `x = mV*y + bV`. */
function intersectLines(mH: number, bH: number, mV: number, bV: number): Point2D | null {
  const denom = 1 - mH * mV;
  if (Math.abs(denom) < 0.15) return null;
  const x = (mV * bH + bV) / denom;
  const y = mH * x + bH;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { x, y };
}

/** Robust least-squares line fit (rejects outliers > 1.8 * MAD). */
function fitLine(points: Point2D[], swapXY: boolean): { m: number; b: number } | null {
  if (points.length < 4) return null;
  const xs = points.map((p) => (swapXY ? p.y : p.x));
  const ys = points.map((p) => (swapXY ? p.x : p.y));

  const fitSubset = (indices: number[]) => {
    let sx = 0,
      sy = 0,
      sxx = 0,
      sxy = 0;
    const n = indices.length;
    for (const idx of indices) {
      sx += xs[idx];
      sy += ys[idx];
      sxx += xs[idx] * xs[idx];
      sxy += xs[idx] * ys[idx];
    }
    const denom = n * sxx - sx * sx;
    if (Math.abs(denom) < 1e-6) {
      return { m: 0, b: sy / n };
    }
    const m = (n * sxy - sx * sy) / denom;
    const b = (sy - m * sx) / n;
    return { m, b };
  };

  const allIdx = points.map((_, i) => i);
  const first = fitSubset(allIdx);
  const residuals = allIdx.map((i) => Math.abs(ys[i] - (first.m * xs[i] + first.b)));
  const sorted = [...residuals].sort((a, b) => a - b);
  const med = sorted[Math.floor(sorted.length / 2)] || 0;
  const threshold = Math.max(med * 2.0, 2.5);
  const inliers = allIdx.filter((i) => residuals[i] <= threshold);
  return inliers.length >= 4 ? fitSubset(inliers) : first;
}

/**
 * Fits a tight 4-corner quadrilateral to a foreground pixel mask by fitting lines
 * along its top, right, bottom, and left outer contours, falling back cleanly to
 * extremal corner projection if edge lines cannot be intersected cleanly.
 */
function fitQuadFromMask(
  mask: Uint8Array,
  w: number,
  h: number,
  bx0: number,
  by0: number,
  bx1: number,
  by1: number
): QuadCorners {
  const bw = Math.max(1, bx1 - bx0 + 1);
  const bh = Math.max(1, by1 - by0 + 1);

  const topPts: Point2D[] = [];
  const bottomPts: Point2D[] = [];
  const leftPts: Point2D[] = [];
  const rightPts: Point2D[] = [];

  // Sample outer envelope points ignoring extreme 10% corners where lines meet
  const xPad = Math.max(1, Math.floor(bw * 0.1));
  const yPad = Math.max(1, Math.floor(bh * 0.1));

  for (let x = bx0 + xPad; x <= bx1 - xPad; x++) {
    let firstY = -1;
    let lastY = -1;
    for (let y = by0; y <= by1; y++) {
      if (mask[y * w + x]) {
        if (firstY === -1) firstY = y;
        lastY = y;
      }
    }
    if (firstY !== -1) topPts.push({ x, y: firstY });
    if (lastY !== -1) bottomPts.push({ x, y: lastY });
  }

  for (let y = by0 + yPad; y <= by1 - yPad; y++) {
    let firstX = -1;
    let lastX = -1;
    for (let x = bx0; x <= bx1; x++) {
      if (mask[y * w + x]) {
        if (firstX === -1) firstX = x;
        lastX = x;
      }
    }
    if (firstX !== -1) leftPts.push({ x: firstX, y });
    if (lastX !== -1) rightPts.push({ x: lastX, y });
  }

  const topLine = fitLine(topPts, false);
  const bottomLine = fitLine(bottomPts, false);
  const leftLine = fitLine(leftPts, true);
  const rightLine = fitLine(rightPts, true);

  if (topLine && bottomLine && leftLine && rightLine) {
    // Reject absurd slopes (> ~40 deg)
    const slopesOk =
      Math.abs(topLine.m) < 0.85 &&
      Math.abs(bottomLine.m) < 0.85 &&
      Math.abs(leftLine.m) < 0.85 &&
      Math.abs(rightLine.m) < 0.85;

    if (slopesOk) {
      const tl = intersectLines(topLine.m, topLine.b, leftLine.m, leftLine.b);
      const tr = intersectLines(topLine.m, topLine.b, rightLine.m, rightLine.b);
      const br = intersectLines(bottomLine.m, bottomLine.b, rightLine.m, rightLine.b);
      const bl = intersectLines(bottomLine.m, bottomLine.b, leftLine.m, leftLine.b);

      if (tl && tr && br && bl) {
        const quad: QuadCorners = [
          { x: clamp(tl.x / w, 0.01, 0.99), y: clamp(tl.y / h, 0.01, 0.99) },
          { x: clamp(tr.x / w, 0.01, 0.99), y: clamp(tr.y / h, 0.01, 0.99) },
          { x: clamp(br.x / w, 0.01, 0.99), y: clamp(br.y / h, 0.01, 0.99) },
          { x: clamp(bl.x / w, 0.01, 0.99), y: clamp(bl.y / h, 0.01, 0.99) },
        ];
        if (isConvexQuad(quad)) {
          return quad;
        }
      }
    }
  }

  // Fallback: extremal sum/difference corners inside bounding mask
  let tlP = { x: bx0, y: by0 },
    brP = { x: bx1, y: by1 },
    trP = { x: bx1, y: by0 },
    blP = { x: bx0, y: by1 };
  let minSum = Infinity,
    maxSum = -Infinity,
    maxDiff = -Infinity,
    minDiff = Infinity;

  for (let y = by0; y <= by1; y++) {
    for (let x = bx0; x <= bx1; x++) {
      if (!mask[y * w + x]) continue;
      const sum = x + y;
      const diff = x - y;
      if (sum < minSum) {
        minSum = sum;
        tlP = { x, y };
      }
      if (sum > maxSum) {
        maxSum = sum;
        brP = { x, y };
      }
      if (diff > maxDiff) {
        maxDiff = diff;
        trP = { x, y };
      }
      if (diff < minDiff) {
        minDiff = diff;
        blP = { x, y };
      }
    }
  }

  const extremal: QuadCorners = [
    { x: clamp(tlP.x / w, 0.01, 0.99), y: clamp(tlP.y / h, 0.01, 0.99) },
    { x: clamp(trP.x / w, 0.01, 0.99), y: clamp(trP.y / h, 0.01, 0.99) },
    { x: clamp(brP.x / w, 0.01, 0.99), y: clamp(brP.y / h, 0.01, 0.99) },
    { x: clamp(blP.x / w, 0.01, 0.99), y: clamp(blP.y / h, 0.01, 0.99) },
  ];

  if (isConvexQuad(extremal)) {
    return extremal;
  }

  return [
    { x: clamp(bx0 / w, 0.01, 0.99), y: clamp(by0 / h, 0.01, 0.99) },
    { x: clamp((bx1 + 1) / w, 0.01, 0.99), y: clamp(by0 / h, 0.01, 0.99) },
    { x: clamp((bx1 + 1) / w, 0.01, 0.99), y: clamp((by1 + 1) / h, 0.01, 0.99) },
    { x: clamp(bx0 / w, 0.01, 0.99), y: clamp((by1 + 1) / h, 0.01, 0.99) },
  ];
}

/**
 * Detects any prominent document, card, or foreground item inside a downscaled
 * RGBA camera frame (`ImageData`) and returns normalized corners & alignment guidance.
 */
export function detectDocumentOrItem(
  imageData: ImageData,
  precomputedLum?: Uint8ClampedArray
): DetectionResult {
  const { width: w, height: h, data } = imageData;
  const emptyResult: DetectionResult = {
    detected: false,
    confidence: 0,
    corners: null,
    bounds: null,
    areaRatio: 0,
    skewDeg: 0,
    alignmentIssue: 'not_found',
    guidanceText: 'Show item or document in frame',
  };

  if (w < 24 || h < 24 || data.length < w * h * 4) {
    return emptyResult;
  }

  const lum =
    precomputedLum && precomputedLum.length === w * h ? precomputedLum : extractLuminance(imageData);
  const { edges } = computeEdgeAndSmoothMaps(lum, w, h);

  // 1. Estimate background RGB from outer top/left/right margin strips (less prone to bottom torso/desk bias)
  const marginX = Math.max(2, Math.floor(w * 0.06));
  const marginY = Math.max(2, Math.floor(h * 0.06));
  let bgR = 0,
    bgG = 0,
    bgB = 0,
    bgCount = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (y < marginY || x < marginX || x >= w - marginX) {
        const p = (y * w + x) * 4;
        bgR += data[p];
        bgG += data[p + 1];
        bgB += data[p + 2];
        bgCount++;
      }
    }
  }
  bgR /= bgCount || 1;
  bgG /= bgCount || 1;
  bgB /= bgCount || 1;

  // Estimate border color variance
  let bgVarSum = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (y < marginY || x < marginX || x >= w - marginX) {
        const p = (y * w + x) * 4;
        bgVarSum +=
          Math.abs(data[p] - bgR) + Math.abs(data[p + 1] - bgG) + Math.abs(data[p + 2] - bgB);
      }
    }
  }
  const bgMAD = bgVarSum / (bgCount || 1);

  // 2. Edge-bracket enclosure map (captures any textured/colored object bounded by edges)
  const edgeThreshold = 34;
  const rowLeft = new Int16Array(h).fill(-1);
  const rowRight = new Int16Array(h).fill(-1);
  for (let y = 1; y < h - 1; y++) {
    let first = -1,
      last = -1;
    for (let x = 2; x < w - 2; x++) {
      if (edges[y * w + x] >= edgeThreshold) {
        if (first === -1) first = x;
        last = x;
      }
    }
    if (first !== -1 && last - first >= w * 0.14) {
      rowLeft[y] = first;
      rowRight[y] = last;
    }
  }

  const colTop = new Int16Array(w).fill(-1);
  const colBottom = new Int16Array(w).fill(-1);
  for (let x = 1; x < w - 1; x++) {
    let first = -1,
      last = -1;
    for (let y = 2; y < h - 2; y++) {
      if (edges[y * w + x] >= edgeThreshold) {
        if (first === -1) first = y;
        last = y;
      }
    }
    if (first !== -1 && last - first >= h * 0.14) {
      colTop[x] = first;
      colBottom[x] = last;
    }
  }

  // 3. Pixel-level foreground + edge-enclosed mask
  const colorThresh = Math.max(32, bgMAD * 1.42);
  const fgMask = new Uint8Array(w * h);

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      const p = idx * 4;
      const colorDiff =
        Math.abs(data[p] - bgR) + Math.abs(data[p + 1] - bgG) + Math.abs(data[p + 2] - bgB);
      const enclosedX = rowLeft[y] !== -1 && x >= rowLeft[y] && x <= rowRight[y];
      const enclosedY = colTop[x] !== -1 && y >= colTop[x] && y <= colBottom[x];
      const strongEdge = edges[idx] >= edgeThreshold;

      if (colorDiff > colorThresh || (enclosedX && enclosedY) || strongEdge) {
        fgMask[idx] = 1;
      }
    }
  }

  // 4. Downsample foreground mask into coarse grid cells for fast connected-component grouping
  const gridW = Math.min(40, Math.max(16, Math.floor(w / 4)));
  const gridH = Math.min(30, Math.max(12, Math.floor(h / 4)));
  const cellW = w / gridW;
  const cellH = h / gridH;
  const gridActive = new Uint8Array(gridW * gridH);

  for (let gy = 0; gy < gridH; gy++) {
    const y0 = Math.floor(gy * cellH);
    const y1 = Math.min(h, Math.floor((gy + 1) * cellH));
    for (let gx = 0; gx < gridW; gx++) {
      const x0 = Math.floor(gx * cellW);
      const x1 = Math.min(w, Math.floor((gx + 1) * cellW));
      let activeCount = 0;
      let total = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          if (fgMask[y * w + x]) activeCount++;
          total++;
        }
      }
      if (total > 0 && activeCount / total >= 0.4) {
        gridActive[gy * gridW + gx] = 1;
      }
    }
  }

  // 5. Find best connected component (preferring centered, well-bounded, edge-supported region)
  const visited = new Uint8Array(gridW * gridH);
  let bestComponent: {
    cells: number[];
    gx0: number;
    gy0: number;
    gx1: number;
    gy1: number;
    score: number;
  } | null = null;

  const queue = new Int32Array(gridW * gridH);
  for (let start = 0; start < gridW * gridH; start++) {
    if (!gridActive[start] || visited[start]) continue;

    let head = 0,
      tail = 0;
    queue[tail++] = start;
    visited[start] = 1;
    const cells: number[] = [];
    let gx0 = gridW,
      gy0 = gridH,
      gx1 = 0,
      gy1 = 0;

    while (head < tail) {
      const cur = queue[head++];
      cells.push(cur);
      const cx = cur % gridW;
      const cy = Math.floor(cur / gridW);
      if (cx < gx0) gx0 = cx;
      if (cx > gx1) gx1 = cx;
      if (cy < gy0) gy0 = cy;
      if (cy > gy1) gy1 = cy;

      const neighbors = [
        cx > 0 ? cur - 1 : -1,
        cx + 1 < gridW ? cur + 1 : -1,
        cy > 0 ? cur - gridW : -1,
        cy + 1 < gridH ? cur + gridW : -1,
      ];
      for (const n of neighbors) {
        if (n >= 0 && gridActive[n] && !visited[n]) {
          visited[n] = 1;
          queue[tail++] = n;
        }
      }
    }

    const compW = gx1 - gx0 + 1;
    const compH = gy1 - gy0 + 1;
    const boxAreaCells = compW * compH;
    const areaRatio = boxAreaCells / (gridW * gridH);
    const fillDensity = cells.length / boxAreaCells;

    if (areaRatio < 0.05 || fillDensity < 0.42) continue;

    // Penalize blobs glued to outer frame borders with poor center alignment (e.g., sitting person silhouette)
    const touchesBottom = gy1 >= gridH - 1;
    const touchesTop = gy0 === 0;
    const touchesLeft = gx0 === 0;
    const touchesRight = gx1 >= gridW - 1;
    const borderCount =
      (touchesBottom ? 1 : 0) + (touchesTop ? 1 : 0) + (touchesLeft ? 1 : 0) + (touchesRight ? 1 : 0);

    const centerX = (gx0 + gx1 + 1) / (2 * gridW);
    const centerY = (gy0 + gy1 + 1) / (2 * gridH);
    const centerDist = Math.hypot(centerX - 0.5, centerY - 0.5);

    // Reject bottom-edge person silhouettes far below vertical center
    if (touchesBottom && !touchesTop && centerY > 0.74 && areaRatio < 0.45) {
      continue;
    }

    const score = cells.length * (1.25 - centerDist) * (borderCount >= 3 ? 0.55 : 1.0);
    if (!bestComponent || score > bestComponent.score) {
      bestComponent = { cells, gx0, gy0, gx1, gy1, score };
    }
  }

  if (!bestComponent) {
    return emptyResult;
  }

  // Convert component grid bounds to pixel bounds and build cleaned pixel mask
  const bx0 = clamp(Math.floor(bestComponent.gx0 * cellW), 1, w - 2);
  const by0 = clamp(Math.floor(bestComponent.gy0 * cellH), 1, h - 2);
  const bx1 = clamp(Math.ceil((bestComponent.gx1 + 1) * cellW) - 1, bx0 + 1, w - 2);
  const by1 = clamp(Math.ceil((bestComponent.gy1 + 1) * cellH) - 1, by0 + 1, h - 2);

  // Measure real perimeter edge contrast along the 4 edges of the candidate box
  const band = Math.max(2, Math.floor(Math.min(w, h) * 0.04));
  const sampleEdgeBand = (xStart: number, xEnd: number, yStart: number, yEnd: number) => {
    let hits = 0;
    let maxE = 0;
    let total = 0;
    for (let y = clamp(yStart, 1, h - 2); y <= clamp(yEnd, 1, h - 2); y++) {
      for (let x = clamp(xStart, 1, w - 2); x <= clamp(xEnd, 1, w - 2); x++) {
        const e = edges[y * w + x];
        if (e >= 34) hits++;
        if (e > maxE) maxE = e;
        total++;
      }
    }
    return total > 0 && (hits / total >= 0.06 || maxE >= 64);
  };

  const hasTopEdge = sampleEdgeBand(bx0, bx1, by0 - band, by0 + band);
  const hasBottomEdge = sampleEdgeBand(bx0, bx1, by1 - band, by1 + band);
  const hasLeftEdge = sampleEdgeBand(bx0 - band, bx0 + band, by0, by1);
  const hasRightEdge = sampleEdgeBand(bx1 - band, bx1 + band, by0, by1);
  const supportedSides =
    (hasTopEdge ? 1 : 0) + (hasBottomEdge ? 1 : 0) + (hasLeftEdge ? 1 : 0) + (hasRightEdge ? 1 : 0);

  if (supportedSides < 3) {
    return emptyResult;
  }

  // Restrict pixel mask to active component cells
  const compSet = new Uint8Array(gridW * gridH);
  for (const c of bestComponent.cells) compSet[c] = 1;
  const cleanMask = new Uint8Array(w * h);
  for (let y = by0; y <= by1; y++) {
    const gy = clamp(Math.floor(y / cellH), 0, gridH - 1);
    for (let x = bx0; x <= bx1; x++) {
      const gx = clamp(Math.floor(x / cellW), 0, gridW - 1);
      if (compSet[gy * gridW + gx] && fgMask[y * w + x]) {
        cleanMask[y * w + x] = 1;
      }
    }
  }

  // Reject objects running unclosed off the bottom edge (e.g., head/torso sitting in front of webcam)
  if (by1 >= h - 5) {
    let botActive = 0;
    let botSamples = 0;
    for (let y = Math.max(1, h - 4); y <= h - 2; y++) {
      for (let x = bx0; x <= bx1; x++) {
        if (cleanMask[y * w + x]) botActive++;
        botSamples++;
      }
    }
    if (botSamples > 0 && botActive / botSamples > 0.28) {
      return emptyResult;
    }
  }

  const rawCorners = fitQuadFromMask(cleanMask, w, h, bx0, by0, bx1, by1);
  const rawSupports = measureQuadEdgeSupport(edges, w, h, rawCorners);
  const rawStrongSides = rawSupports.filter((s) => s >= 0.24).length;
  const rawMeanSupport = rawSupports.reduce((a, b) => a + b, 0) / 4;

  let corners: QuadCorners | null =
    isValidItemQuad(rawCorners) && rawStrongSides >= 3 && rawMeanSupport >= 0.20
      ? rawCorners
      : null;

  // Fallback to tight upright bounding rectangle only for strictly inset items with clear perimeter contrast
  if (!corners && bx0 >= 6 && by0 >= 6 && bx1 <= w - 7 && by1 <= h - 7) {
    const bboxQuad: QuadCorners = [
      { x: bx0 / w, y: by0 / h },
      { x: (bx1 + 1) / w, y: by0 / h },
      { x: (bx1 + 1) / w, y: (by1 + 1) / h },
      { x: bx0 / w, y: (by1 + 1) / h },
    ];
    const bboxSupports = measureQuadEdgeSupport(edges, w, h, bboxQuad);
    const bboxStrongSides = bboxSupports.filter((s) => s >= 0.24).length;
    const bboxMeanSupport = bboxSupports.reduce((a, b) => a + b, 0) / 4;
    if (isValidItemQuad(bboxQuad) && bboxStrongSides >= 3 && bboxMeanSupport >= 0.22) {
      corners = bboxQuad;
    }
  }

  if (!corners) {
    return emptyResult;
  }

  const areaRatio = ((bx1 - bx0 + 1) * (by1 - by0 + 1)) / (w * h);
  const normBounds = {
    x: bx0 / w,
    y: by0 / h,
    width: (bx1 - bx0 + 1) / w,
    height: (by1 - by0 + 1) / h,
  };

  const topAngle = Math.atan2(corners[1].y - corners[0].y, corners[1].x - corners[0].x) * (180 / Math.PI);
  const botAngle = Math.atan2(corners[2].y - corners[3].y, corners[2].x - corners[3].x) * (180 / Math.PI);
  const skewDeg = (topAngle + botAngle) / 2;

  const cx = normBounds.x + normBounds.width / 2;
  const cy = normBounds.y + normBounds.height / 2;

  let alignmentIssue: AlignmentIssue = 'none';
  let guidanceText = 'Item aligned — Hold steady';

  if (areaRatio < 0.13) {
    alignmentIssue = 'too_small';
    guidanceText = 'Move item closer to frame';
  } else if (areaRatio > 0.91) {
    alignmentIssue = 'too_close';
    guidanceText = 'Move slightly back from camera';
  } else if (Math.abs(cx - 0.5) > 0.23 || Math.abs(cy - 0.5) > 0.23) {
    alignmentIssue = 'off_center';
    guidanceText = 'Center item inside border';
  } else if (Math.abs(skewDeg) > 25) {
    alignmentIssue = 'skewed';
    guidanceText = 'Straighten angle slightly';
  }

  const confidence = clamp(
    0.45 + supportedSides * 0.12 + (alignmentIssue === 'none' ? 0.1 : 0),
    0,
    0.99
  );

  return {
    detected: true,
    confidence,
    corners,
    bounds: normBounds,
    areaRatio,
    skewDeg,
    alignmentIssue,
    guidanceText,
  };
}

/** Solves an 8x8 linear system Ax = b via Gaussian elimination with partial pivoting. */
function solve8x8(A: number[][], b: number[]): number[] | null {
  const n = 8;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const val = Math.abs(M[r][col]);
      if (val > maxVal) {
        maxVal = val;
        pivotRow = r;
      }
    }
    if (maxVal < 1e-9) return null;
    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }

    const pivot = M[col][col];
    for (let c = col; c <= n; c++) M[col][c] /= pivot;

    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      if (Math.abs(factor) < 1e-12) continue;
      for (let c = col; c <= n; c++) {
        M[r][c] -= factor * M[col][c];
      }
    }
  }

  return M.map((row) => row[n]);
}

/**
 * Computes planar homography mapping 4 destination points `(u, v)` to 4 source points `(x, y)`.
 * Returns 9 coefficients `[h0..h7, 1]` where `[x', y', w'] = H * [u, v, 1]`.
 */
export function computeHomography(srcQuad: QuadCorners, dstQuad: QuadCorners): number[] | null {
  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const sx = srcQuad[i].x;
    const sy = srcQuad[i].y;
    const dx = dstQuad[i].x;
    const dy = dstQuad[i].y;
    A.push([sx, sy, 1, 0, 0, 0, -dx * sx, -dx * sy]);
    b.push(dx);
    A.push([0, 0, 0, sx, sy, 1, -dy * sx, -dy * sy]);
    b.push(dy);
  }

  const h = solve8x8(A, b);
  return h ? [...h, 1] : null;
}

/**
 * Perspective-warps and crops an upright rectangular RGBA `ImageData` from `srcData`
 * using the supplied normalized 4-corner quadrilateral `[TL, TR, BR, BL]`.
 */
export function rectifyQuadImageData(
  srcData: ImageData,
  normalizedCorners: QuadCorners,
  maxDimension = 1400
): ImageData {
  const { width: srcW, height: srcH, data: src } = srcData;

  const srcQuad: QuadCorners = [
    { x: clamp(normalizedCorners[0].x * srcW, 0, srcW - 1), y: clamp(normalizedCorners[0].y * srcH, 0, srcH - 1) },
    { x: clamp(normalizedCorners[1].x * srcW, 0, srcW - 1), y: clamp(normalizedCorners[1].y * srcH, 0, srcH - 1) },
    { x: clamp(normalizedCorners[2].x * srcW, 0, srcW - 1), y: clamp(normalizedCorners[2].y * srcH, 0, srcH - 1) },
    { x: clamp(normalizedCorners[3].x * srcW, 0, srcW - 1), y: clamp(normalizedCorners[3].y * srcH, 0, srcH - 1) },
  ];

  const topW = dist(srcQuad[0], srcQuad[1]);
  const botW = dist(srcQuad[3], srcQuad[2]);
  const leftH = dist(srcQuad[0], srcQuad[3]);
  const rightH = dist(srcQuad[1], srcQuad[2]);

  let outW = Math.max(64, Math.round(Math.max(topW, botW)));
  let outH = Math.max(64, Math.round(Math.max(leftH, rightH)));

  if (Math.max(outW, outH) > maxDimension) {
    const scale = maxDimension / Math.max(outW, outH);
    outW = Math.max(64, Math.round(outW * scale));
    outH = Math.max(64, Math.round(outH * scale));
  }

  const dstQuad: QuadCorners = [
    { x: 0, y: 0 },
    { x: outW - 1, y: 0 },
    { x: outW - 1, y: outH - 1 },
    { x: 0, y: outH - 1 },
  ];

  // Inverse mapping: dst(u, v) -> src(x, y)
  const Hinv = computeHomography(dstQuad, srcQuad);
  if (!Hinv) {
    return srcData;
  }

  const outBytes = new Uint8ClampedArray(outW * outH * 4);
  const [h0, h1, h2, h3, h4, h5, h6, h7] = Hinv;
  const maxX = srcW - 1;
  const maxY = srcH - 1;
  const rowStride = srcW * 4;

  for (let v = 0; v < outH; v++) {
    let nx = h1 * v + h2;
    let ny = h4 * v + h5;
    let nw = h7 * v + 1;
    let dstIdx = v * outW * 4;

    for (let u = 0; u < outW; u++, nx += h0, ny += h3, nw += h6, dstIdx += 4) {
      const invW = 1 / nw;
      let sx = nx * invW;
      let sy = ny * invW;
      if (sx < 0) sx = 0;
      else if (sx > maxX) sx = maxX;
      if (sy < 0) sy = 0;
      else if (sy > maxY) sy = maxY;

      const x0 = sx | 0;
      const y0 = sy | 0;
      const x1 = x0 + 1 < srcW ? x0 + 1 : x0;
      const y1 = y0 + 1 < srcH ? y0 + 1 : y0;
      const fx = sx - x0;
      const fy = sy - y0;
      const invFx = 1 - fx;
      const invFy = 1 - fy;

      const row0 = y0 * rowStride;
      const row1 = y1 * rowStride;
      const p00 = row0 + x0 * 4;
      const p10 = row0 + x1 * 4;
      const p01 = row1 + x0 * 4;
      const p11 = row1 + x1 * 4;

      const w00 = invFx * invFy;
      const w10 = fx * invFy;
      const w01 = invFx * fy;
      const w11 = fx * fy;

      outBytes[dstIdx] = src[p00] * w00 + src[p10] * w10 + src[p01] * w01 + src[p11] * w11;
      outBytes[dstIdx + 1] =
        src[p00 + 1] * w00 + src[p10 + 1] * w10 + src[p01 + 1] * w01 + src[p11 + 1] * w11;
      outBytes[dstIdx + 2] =
        src[p00 + 2] * w00 + src[p10 + 2] * w10 + src[p01 + 2] * w01 + src[p11 + 2] * w11;
      outBytes[dstIdx + 3] = 255;
    }
  }

  return typeof ImageData !== 'undefined'
    ? new ImageData(outBytes, outW, outH)
    : ({ data: outBytes, width: outW, height: outH } as ImageData);
}

/**
 * Captures the current `<video>` frame at crisp document resolution, and if `autoAlign` is enabled
 * with a valid convex quadrilateral, automatically straightens & crops the item.
 */
export async function captureAlignedFromVideo(
  video: HTMLVideoElement,
  corners: QuadCorners | null,
  options: { autoAlign?: boolean; jpegQuality?: number } = {}
): Promise<AlignedCaptureResult | null> {
  const { autoAlign = true, jpegQuality = 0.92 } = options;
  const rawW = video.videoWidth || 1280;
  const rawH = video.videoHeight || 720;
  // Cap intermediate capture buffer at 1600px on longest edge so 4K mobile sensors process in <60ms
  const capScale = Math.max(rawW, rawH) > 1600 ? 1600 / Math.max(rawW, rawH) : 1;
  const srcW = Math.max(1, Math.round(rawW * capScale));
  const srcH = Math.max(1, Math.round(rawH * capScale));

  const fullCanvas = document.createElement('canvas');
  fullCanvas.width = srcW;
  fullCanvas.height = srcH;
  const fullCtx = fullCanvas.getContext('2d');
  if (!fullCtx) return null;

  fullCtx.drawImage(video, 0, 0, srcW, srcH);

  let outCanvas = fullCanvas;
  let wasAligned = false;

  if (autoAlign && corners && isConvexQuad(corners)) {
    try {
      const fullImg = fullCtx.getImageData(0, 0, srcW, srcH);
      const rectified = rectifyQuadImageData(fullImg, corners);
      if (rectified.width >= 64 && rectified.height >= 64) {
        const warpCanvas = document.createElement('canvas');
        warpCanvas.width = rectified.width;
        warpCanvas.height = rectified.height;
        const warpCtx = warpCanvas.getContext('2d');
        if (warpCtx) {
          warpCtx.putImageData(rectified, 0, 0);
          outCanvas = warpCanvas;
          wasAligned = true;
        }
      }
    } catch {
      // SecurityError / tainted canvas fallback -> keep uncropped full frame cleanly
    }
  }

  const dataUrl = outCanvas.toDataURL('image/jpeg', jpegQuality);
  const blob = await new Promise<Blob>((resolve) => {
    outCanvas.toBlob(
      (b) => resolve(b || new Blob([], { type: 'image/jpeg' })),
      'image/jpeg',
      jpegQuality
    );
  });

  return {
    blob,
    dataUrl,
    width: outCanvas.width,
    height: outCanvas.height,
    wasAligned,
    cornersUsed: wasAligned ? corners : null,
  };
}
