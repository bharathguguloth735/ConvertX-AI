import { useState, useEffect, useRef, useCallback } from 'react';
import {
  DetectionResult,
  QuadCorners,
  AlignedCaptureResult,
  detectDocumentOrItem,
  extractLuminance,
  computeFrameMotion,
  smoothQuadCorners,
  maxCornerDelta,
  captureAlignedFromVideo,
} from '@/utils/documentScanner';

export interface UseAutoCameraScannerOptions {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  isActive: boolean;
  autoCaptureEnabled: boolean;
  autoAlignEnabled: boolean;
  onCapture: (result: AlignedCaptureResult, isAutoCapture: boolean) => void;
}

const IDLE_DETECTION: DetectionResult = {
  detected: false,
  confidence: 0,
  corners: null,
  bounds: null,
  areaRatio: 0,
  skewDeg: 0,
  alignmentIssue: 'not_found',
  guidanceText: 'Show item or document in frame',
};

const ANALYSIS_INTERVAL_MS = 50;
const ANALYSIS_TARGET_WIDTH = 160;
const MOTION_STEADY_THRESHOLD = 0.11;
const CORNER_STEADY_THRESHOLD = 0.068;
const STABILITY_STEP = 0.5; // ~2 steady frames (~100ms) -> ultra-fast auto capture
const SCENE_SWAP_DIFF = 0.08;
const AUTO_REARM_MS = 850;

/**
 * Runs live computer-vision document/item detection on a `<video>` feed,
 * tracks alignment and steadiness, and automatically captures & straightens the item.
 */
export function useAutoCameraScanner({
  videoRef,
  isActive,
  autoCaptureEnabled,
  autoAlignEnabled,
  onCapture,
}: UseAutoCameraScannerOptions) {
  const [detection, setDetection] = useState<DetectionResult>(IDLE_DETECTION);
  const [smoothedCorners, setSmoothedCorners] = useState<QuadCorners | null>(null);
  const [isSteady, setIsSteady] = useState<boolean>(false);
  const [stabilityProgress, setStabilityProgress] = useState<number>(0);
  const [awaitingNewItem, setAwaitingNewItem] = useState<boolean>(false);
  const [shutterFlash, setShutterFlash] = useState<boolean>(false);
  const [videoSize, setVideoSize] = useState<{ width: number; height: number }>({
    width: 1280,
    height: 720,
  });

  const analysisCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevLumRef = useRef<Uint8ClampedArray | null>(null);
  const capturedSignatureLumRef = useRef<Uint8ClampedArray | null>(null);
  const lastCaptureAtRef = useRef<number>(0);
  const smoothedCornersRef = useRef<QuadCorners | null>(null);
  const lostFramesRef = useRef<number>(0);
  const progressRef = useRef<number>(0);
  const awaitingNewItemRef = useRef<boolean>(false);
  const capturingRef = useRef<boolean>(false);
  const onCaptureRef = useRef(onCapture);
  onCaptureRef.current = onCapture;

  const triggerFlash = useCallback(() => {
    setShutterFlash(true);
    setTimeout(() => setShutterFlash(false), 220);
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(45);
      } catch {}
    }
  }, []);

  const resetCaptureLock = useCallback(() => {
    awaitingNewItemRef.current = false;
    setAwaitingNewItem(false);
    capturedSignatureLumRef.current = null;
    progressRef.current = 0;
    setStabilityProgress(0);
  }, []);

  const executeCapture = useCallback(
    async (
      cornersToUse: QuadCorners | null,
      isAuto: boolean,
      signatureLum?: Uint8ClampedArray | null
    ): Promise<AlignedCaptureResult | null> => {
      const video = videoRef.current;
      if (capturingRef.current || !video) return null;
      capturingRef.current = true;

      try {
        triggerFlash();
        const captured = await captureAlignedFromVideo(video, cornersToUse, {
          autoAlign: autoAlignEnabled,
          jpegQuality: 0.94,
        });
        if (!captured) return null;

        lastCaptureAtRef.current = Date.now();
        progressRef.current = 0;
        setStabilityProgress(0);

        if (isAuto) {
          awaitingNewItemRef.current = true;
          setAwaitingNewItem(true);
          capturedSignatureLumRef.current = signatureLum || prevLumRef.current;
        }

        onCaptureRef.current(captured, isAuto);
        return captured;
      } finally {
        setTimeout(() => {
          capturingRef.current = false;
        }, 650);
      }
    },
    [videoRef, autoAlignEnabled, triggerFlash]
  );

  const sampleQuickCorners = useCallback((video: HTMLVideoElement): QuadCorners | null => {
    try {
      if (!video.videoWidth || !video.videoHeight || typeof document === 'undefined') return null;
      const aw = ANALYSIS_TARGET_WIDTH;
      const ah = Math.max(48, Math.round((ANALYSIS_TARGET_WIDTH * video.videoHeight) / video.videoWidth));
      if (!analysisCanvasRef.current) {
        analysisCanvasRef.current = document.createElement('canvas');
      }
      const canvas = analysisCanvasRef.current;
      canvas.width = aw;
      canvas.height = ah;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return null;
      ctx.drawImage(video, 0, 0, aw, ah);
      const imgData = ctx.getImageData(0, 0, aw, ah);
      return detectDocumentOrItem(imgData).corners;
    } catch {
      return null;
    }
  }, []);

  const manualCapture = useCallback(() => {
    let cornersToUse = smoothedCornersRef.current;
    if (!cornersToUse && autoAlignEnabled && videoRef.current) {
      cornersToUse = sampleQuickCorners(videoRef.current);
    }
    return executeCapture(cornersToUse, false, prevLumRef.current);
  }, [executeCapture, sampleQuickCorners, autoAlignEnabled, videoRef]);

  useEffect(() => {
    if (!isActive) {
      prevLumRef.current = null;
      smoothedCornersRef.current = null;
      progressRef.current = 0;
      awaitingNewItemRef.current = false;
      capturingRef.current = false;
      capturedSignatureLumRef.current = null;
      setDetection(IDLE_DETECTION);
      setSmoothedCorners(null);
      setIsSteady(false);
      setStabilityProgress(0);
      setAwaitingNewItem(false);
      return;
    }

    const analyzeFrame = () => {
      const video = videoRef.current;
      if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
        return;
      }

      const vw = video.videoWidth;
      const vh = video.videoHeight;
      setVideoSize((prev) => (prev.width === vw && prev.height === vh ? prev : { width: vw, height: vh }));

      const aw = ANALYSIS_TARGET_WIDTH;
      const ah = Math.max(48, Math.round((ANALYSIS_TARGET_WIDTH * vh) / vw));

      if (!analysisCanvasRef.current && typeof document !== 'undefined') {
        analysisCanvasRef.current = document.createElement('canvas');
      }
      const canvas = analysisCanvasRef.current;
      if (!canvas) return;
      if (canvas.width !== aw) canvas.width = aw;
      if (canvas.height !== ah) canvas.height = ah;

      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      let imgData: ImageData;
      try {
        ctx.drawImage(video, 0, 0, aw, ah);
        imgData = ctx.getImageData(0, 0, aw, ah);
      } catch {
        return;
      }

      const currLum = extractLuminance(imgData);
      const motion = computeFrameMotion(prevLumRef.current, currLum);
      prevLumRef.current = currLum;

      // Duplicate-frame guard after an auto-capture
      if (awaitingNewItemRef.current) {
        const elapsed = Date.now() - lastCaptureAtRef.current;
        const sceneDiff = computeFrameMotion(capturedSignatureLumRef.current, currLum);
        if (elapsed >= AUTO_REARM_MS && sceneDiff >= SCENE_SWAP_DIFF) {
          awaitingNewItemRef.current = false;
          setAwaitingNewItem(false);
          capturedSignatureLumRef.current = null;
        }
      }

      const det = detectDocumentOrItem(imgData, currLum);
      setDetection(det);

      let cornerDelta = 1;
      let activeCorners: QuadCorners | null = smoothedCornersRef.current;

      if (det.detected && det.corners) {
        lostFramesRef.current = 0;
        cornerDelta = maxCornerDelta(smoothedCornersRef.current, det.corners);
        activeCorners = smoothQuadCorners(smoothedCornersRef.current, det.corners, 0.52);
        smoothedCornersRef.current = activeCorners;
        setSmoothedCorners(activeCorners);
      } else {
        lostFramesRef.current += 1;
        if (lostFramesRef.current >= 3) {
          activeCorners = null;
          smoothedCornersRef.current = null;
          setSmoothedCorners(null);
        }
      }

      const steadyNow =
        det.detected &&
        ((cornerDelta < 0.035 && motion < 0.16) ||
          (motion < MOTION_STEADY_THRESHOLD && cornerDelta < CORNER_STEADY_THRESHOLD));
      setIsSteady(steadyNow);

      if (
        autoCaptureEnabled &&
        !awaitingNewItemRef.current &&
        !capturingRef.current &&
        det.detected &&
        det.alignmentIssue === 'none' &&
        activeCorners
      ) {
        if (steadyNow) {
          const nextProg = Math.min(1, progressRef.current + STABILITY_STEP);
          progressRef.current = nextProg;
          setStabilityProgress(nextProg);

          if (nextProg >= 1) {
            void executeCapture(activeCorners, true, currLum);
          }
        } else if (cornerDelta > 0.09 || motion > 0.18) {
          const decayed = Math.max(0, progressRef.current - 0.08);
          progressRef.current = decayed;
          setStabilityProgress(decayed);
        }
      } else {
        if (progressRef.current > 0) {
          const resetProg = Math.max(0, progressRef.current - 0.25);
          progressRef.current = resetProg;
          setStabilityProgress(resetProg);
        }
      }
    };

    const videoEl = videoRef.current;
    const onFrameReady = () => analyzeFrame();
    if (videoEl && typeof videoEl.addEventListener === 'function') {
      videoEl.addEventListener('loadeddata', onFrameReady);
      videoEl.addEventListener('playing', onFrameReady);
    }

    const initialTimer = window.setTimeout(analyzeFrame, 0);
    const timer = window.setInterval(analyzeFrame, ANALYSIS_INTERVAL_MS);

    return () => {
      if (videoEl && typeof videoEl.removeEventListener === 'function') {
        videoEl.removeEventListener('loadeddata', onFrameReady);
        videoEl.removeEventListener('playing', onFrameReady);
      }
      window.clearTimeout(initialTimer);
      window.clearInterval(timer);
    };
  }, [isActive, videoRef, autoCaptureEnabled, executeCapture]);

  return {
    detection,
    smoothedCorners,
    videoSize,
    isSteady,
    stabilityProgress,
    awaitingNewItem,
    shutterFlash,
    manualCapture,
    resetCaptureLock,
  };
}
