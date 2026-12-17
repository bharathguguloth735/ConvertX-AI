import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useDropzone } from 'react-dropzone';
import {
  Camera,
  Upload,
  RotateCw,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  CheckCircle2,
  X,
  RefreshCw,
  FileText,
  SwitchCamera,
  ArrowLeft,
} from 'lucide-react';
import api from '@/api/client';
import { getDownloadUrlWithToken } from '@/utils/downloadHelper';
import { BackToToolsButton } from '@/components/BackToToolsButton';
import { SubscriptionDownloadGate } from '@/components/SubscriptionDownloadGate';
import { useToolSubscriptionGate } from '@/hooks/useToolSubscriptionGate';
import { executeSmartBack } from '@/utils/navigationTracker';
import { imagesToPDFLocally } from '@/utils/clientPdfEngine';
import toast from 'react-hot-toast';
import { CustomOutputNameField, buildFinalFilename } from './common/CustomOutputNameField';
import { GuestModeBanner } from './common/GuestModeBanner';
import { CameraScannerOverlay } from '@/components/common/CameraScannerOverlay';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { useAutoCameraScanner } from '@/hooks/useAutoCameraScanner';
import { useToolKeyboardAndPaste } from '@/hooks/useToolKeyboardAndPaste';
import type { AlignedCaptureResult } from '@/utils/documentScanner';
import {
  registerCameraStream,
  releaseStreamTracks,
  stopAllActiveCameraStreams,
} from '@/utils/cameraStream';

interface ScannedPage {
  id: string;
  blob: Blob;
  previewUrl: string;
  rotation: number;
  filter: 'none' | 'bw' | 'grayscale' | 'contrast';
}

interface ExtraDownloadPage {
  url: string;
  filename: string;
  size: number;
}

const MAX_SCAN_EXPORT_DIM = 1800;
const PASS_THROUGH_MAX_BYTES = 1_800_000;

function revokeBlobUrl(url?: string | null): void {
  if (url && url.startsWith('blob:') && typeof URL.revokeObjectURL === 'function') {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // Ignore cleanup errors
    }
  }
}

export type DocumentOutputFormat = 'pdf' | 'jpg';

export const ScanToPDFToolPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const gate = useToolSubscriptionGate('pdf-scan', 'Scan to PDF');
  const [pages, setPages] = useState<ScannedPage[]>([]);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState<boolean>(false);
  const [isCameraActive, setIsCameraActive] = useState<boolean>(true);
  const [isStartingCamera, setIsStartingCamera] = useState<boolean>(true);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [activeFacingMode, setActiveFacingMode] = useState<'environment' | 'user'>('environment');
  const [lastCaptureToast, setLastCaptureToast] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [outputFormat, setOutputFormat] = useState<DocumentOutputFormat>('pdf');
  const [customFilename, setCustomFilename] = useState<string>('scanned_document.pdf');
  const [resultFormat, setResultFormat] = useState<string>('pdf');
  const [result, setResult] = useState<{
    download_url: string;
    filename: string;
    size: number;
    extraPages?: ExtraDownloadPage[];
  } | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraRequestIdRef = useRef(0);
  const processedCapturedFileRef = useRef<File | null>(null);
  const isMountedRef = useRef(true);
  const resultCardRef = useRef<HTMLDivElement | null>(null);
  const cameraSectionRef = useRef<HTMLDivElement | null>(null);
  const scannedSectionRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const scrollToScannedSection = useCallback(() => {
    window.setTimeout(() => {
      if (scannedSectionRef.current && typeof scannedSectionRef.current.scrollIntoView === 'function') {
        scannedSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
      }
    }, 60);
  }, []);

  // Stop Camera and cleanly release ALL hardware tracks & pending getUserMedia requests
  const stopCamera = useCallback(() => {
    cameraRequestIdRef.current += 1;
    releaseStreamTracks(streamRef.current, videoRef.current);
    stopAllActiveCameraStreams(videoRef.current);
    streamRef.current = null;
    if (isMountedRef.current) {
      setIsStartingCamera(false);
      setIsCameraActive(false);
    }
  }, []);

  const handleScannerCapture = useCallback(
    (captured: AlignedCaptureResult, isAuto: boolean) => {
      const hasBlob = captured.blob && captured.blob.size > 0;
      const previewUrl =
        hasBlob && typeof URL.createObjectURL === 'function'
          ? URL.createObjectURL(captured.blob)
          : captured.dataUrl;
      const newPage: ScannedPage = {
        id: `scan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        blob: captured.blob,
        previewUrl,
        rotation: 0,
        filter: 'none',
      };
      setPages((prev) => [...prev, newPage]);

      const msg = isAuto
        ? captured.wasAligned
          ? 'Auto-aligned & captured!'
          : 'Auto-captured!'
        : captured.wasAligned
        ? 'Aligned & captured!'
        : 'Captured!';
      setLastCaptureToast(msg);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => {
        if (isMountedRef.current) setLastCaptureToast(null);
      }, 3200);

      // Automatically close the camera and direct the user to scanned preview & download options
      stopCamera();
      scrollToScannedSection();
    },
    [stopCamera, scrollToScannedSection]
  );

  const {
    detection: scannerDetection,
    smoothedCorners,
    videoSize,
    isSteady,
    stabilityProgress,
    awaitingNewItem,
    shutterFlash,
    manualCapture,
    resetCaptureLock,
  } = useAutoCameraScanner({
    videoRef,
    isActive: isCameraActive && !isStartingCamera && !cameraError && !result,
    autoCaptureEnabled: true,
    autoAlignEnabled: true,
    onCapture: handleScannerCapture,
  });

  // Synchronize custom filename extension dynamically whenever format changes
  const handleFormatChange = (newFormat: DocumentOutputFormat) => {
    setOutputFormat(newFormat);
    setCustomFilename((prev) => {
      if (!prev || !prev.trim() || prev.startsWith('scanned_document')) {
        return `scanned_document.${newFormat}`;
      }
      const lastDotIndex = prev.lastIndexOf('.');
      if (lastDotIndex > 0) {
        const base = prev.substring(0, lastDotIndex);
        return `${base}.${newFormat}`;
      }
      return `${prev}.${newFormat}`;
    });
  };

  // Scroll smoothly to Result Card at top when conversion completes, preventing footer clamping
  useEffect(() => {
    if (result) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      if (document.documentElement) document.documentElement.scrollTop = 0;
      if (document.body) document.body.scrollTop = 0;

      const timer = setTimeout(() => {
        if (resultCardRef.current) {
          resultCardRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
          window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
        }
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [result]);

  // Callback ref: directly attaches MediaStream to <video> only when camera is actively open
  const setVideoRef = (el: HTMLVideoElement | null) => {
    videoRef.current = el;
    if (el && isCameraActive && streamRef.current && el.srcObject !== streamRef.current) {
      el.srcObject = streamRef.current;
      el.play().catch(() => {});
    }
  };

  // Load photo captured directly from camera sheet or preloaded file with deduplication
  useEffect(() => {
    const captured =
      (location.state as { capturedFile?: File; incomingFile?: File; initialFile?: File })?.capturedFile ||
      (location.state as any)?.incomingFile ||
      (location.state as any)?.initialFile;
    if (captured && processedCapturedFileRef.current !== captured) {
      processedCapturedFileRef.current = captured;
      stopCamera();
      const newPage: ScannedPage = {
        id: `page-${Date.now()}-${Math.random()}`,
        blob: captured,
        previewUrl: URL.createObjectURL(captured),
        rotation: 0,
        filter: 'none',
      };
      setPages((prev) => {
        // Prevent duplicate page addition
        if (
          prev.some(
            (p) =>
              p.blob.size === captured.size &&
              ('name' in p.blob ? (p.blob as File).name === captured.name : true)
          )
        ) {
          return prev;
        }
        return [...prev, newPage];
      });
      // Clear React Router state cleanly so re-renders or StrictMode never re-process this file
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.state, location.pathname, navigate]);

  // Start Camera with resilient 3-tier fallback (rear environment camera on phone/tablet, webcam on PC)
  const startCamera = async (facing: 'environment' | 'user' = activeFacingMode) => {
    const requestId = ++cameraRequestIdRef.current;
    setIsStartingCamera(true);
    setCameraError(null);
    setIsCameraActive(true);

    window.setTimeout(() => {
      if (cameraSectionRef.current && typeof cameraSectionRef.current.scrollIntoView === 'function') {
        cameraSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 60);

    try {
      releaseStreamTracks(streamRef.current, videoRef.current);
      streamRef.current = null;

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Camera access is not supported by this browser.');
      }

      let stream: MediaStream | null = null;
      let lastErr: any = null;

      // Tier 1: Ideal facingMode with document resolution (1080p)
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
        });
      } catch (e1) {
        lastErr = e1;
        // Tier 2: Relaxed resolution with facingMode
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: facing },
          });
        } catch (e2) {
          lastErr = e2;
          // Tier 3: Any video device (essential for PC webcams)
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: true,
            });
          } catch (e3) {
            lastErr = e3;
          }
        }
      }

      if (!stream) {
        throw lastErr || new Error('No camera stream available');
      }

      registerCameraStream(stream);

      // Abort & stop tracks immediately if camera was closed, superseded, or unmounted while awaiting permission
      if (!isMountedRef.current || requestId !== cameraRequestIdRef.current) {
        releaseStreamTracks(stream, null);
        return;
      }

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        try {
          await videoRef.current.play();
        } catch {}
      }

      if (!isMountedRef.current || requestId !== cameraRequestIdRef.current) {
        releaseStreamTracks(stream, videoRef.current);
        streamRef.current = null;
        return;
      }

      setIsCameraActive(true);
      setCameraError(null);
    } catch (err: any) {
      if (!isMountedRef.current || requestId !== cameraRequestIdRef.current) {
        return;
      }
      console.warn('Camera start warning:', err);
      const isDenied = err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError';
      const msg = isDenied
        ? 'Camera permission was denied. Please allow camera access in your browser or use the capture options below.'
        : err?.message || 'Unable to access camera directly.';
      setCameraError(msg);
      setIsCameraActive(false);
    } finally {
      if (isMountedRef.current && requestId === cameraRequestIdRef.current) {
        setIsStartingCamera(false);
      }
    }
  };

  // Unified back handler for the top navigation Back button
  const handleTopBack = (): boolean | void => {
    if (pages.length > 0 && !result) {
      setShowDiscardConfirm(true);
      return true; // Cancel immediate navigation until confirmed in-app
    }
    stopCamera();
    return false; // Proceed with smart back navigation
  };

  const handleConfirmDiscardAndLeave = () => {
    setShowDiscardConfirm(false);
    stopCamera();
    setPages((prev) => {
      prev.forEach((p) => revokeBlobUrl(p.previewUrl));
      return [];
    });
    executeSmartBack(navigate, {
      fallbackUrl: '/tools?category=pdf',
      locationState: location.state,
    });
  };

  // In-camera back button handler
  const handleCameraBack = () => {
    if (pages.length > 0) {
      // If user already captured pages, minimize camera to view & convert the pages
      stopCamera();
    } else {
      // If no pages, navigate back to where they came from cleanly
      stopCamera();
      executeSmartBack(navigate, {
        fallbackUrl: '/tools?category=pdf',
        locationState: location.state,
      });
    }
  };

  // Automatically open camera immediately when user opens Scan Doc on Mobile, Tablet, and PC
  useEffect(() => {
    isMountedRef.current = true;

    const handlePageHide = () => {
      stopCamera();
    };
    window.addEventListener('popstate', handlePageHide);
    window.addEventListener('pagehide', handlePageHide);

    const hasPreloaded =
      Boolean((location.state as any)?.capturedFile ||
      (location.state as any)?.incomingFile ||
      (location.state as any)?.initialFile);

    if (!hasPreloaded && pages.length === 0 && !result) {
      void startCamera();
    }

    return () => {
      isMountedRef.current = false;
      window.removeEventListener('popstate', handlePageHide);
      window.removeEventListener('pagehide', handlePageHide);
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      stopCamera();
    };
  }, []);

  const handleAddNewScannedFiles = (acceptedFiles: File[]) => {
    if (acceptedFiles.length === 0) return;
    const newPages: ScannedPage[] = acceptedFiles.map((file) => ({
      id: `page-${Date.now()}-${Math.random()}`,
      blob: file,
      previewUrl: URL.createObjectURL(file),
      rotation: 0,
      filter: 'none',
    }));
    setPages((prev) => [...prev, ...newPages]);
    stopCamera();
    scrollToScannedSection();
  };

  // Global Ctrl+V image paste & Enter to build scanned PDF
  useToolKeyboardAndPaste({
    acceptExtensions: ['jpg', 'jpeg', 'png', 'webp'],
    multiple: true,
    onPasteFiles: (pasted) => handleAddNewScannedFiles(pasted),
    pasteToastLabel: 'Scan to PDF',
    unsupportedPasteMessage: 'Please paste an image (JPG, PNG, WebP) to add a scanned page.',
    onSubmit: () => handleConvertScannedDocument(),
    canSubmit: pages.length > 0 && !isProcessing && !result && !showDiscardConfirm,
    disabled: showDiscardConfirm,
  });

  // Dropzone for existing scan uploads
  const { getRootProps, getInputProps } = useDropzone({
    accept: {
      'image/jpeg': ['.jpg', '.jpeg'],
      'image/png': ['.png'],
      'image/webp': ['.webp'],
    },
    onDrop: handleAddNewScannedFiles,
  });

  // Flip Camera
  const toggleFacingMode = () => {
    const nextFacing = activeFacingMode === 'environment' ? 'user' : 'environment';
    setActiveFacingMode(nextFacing);
    if (isCameraActive) {
      startCamera(nextFacing);
    }
  };

  // Move page in reel
  const movePage = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= pages.length) return;
    const updated = [...pages];
    const [moved] = updated.splice(fromIndex, 1);
    updated.splice(toIndex, 0, moved);
    setPages(updated);
  };

  // Rotate page
  const rotatePage = (index: number) => {
    setPages((prev) =>
      prev.map((p, i) => (i === index ? { ...p, rotation: (p.rotation + 90) % 360 } : p))
    );
  };

  // Delete page
  const deletePage = (pageId: string) => {
    setPages((prev) => {
      const removed = prev.find((page) => page.id === pageId);
      if (removed) revokeBlobUrl(removed.previewUrl);
      return prev.filter((page) => page.id !== pageId);
    });
  };

  // Apply adaptive B&W / Contrast / Grayscale filter onto canvas before submission
  const applyFilterToCanvas = (img: HTMLImageElement, filter: string, rotation: number): Promise<Blob> => {
    return new Promise((resolve, reject) => {
      const natW = Math.max(1, img.naturalWidth || img.width || 1);
      const natH = Math.max(1, img.naturalHeight || img.height || 1);
      const scale = Math.min(1, MAX_SCAN_EXPORT_DIM / Math.max(natW, natH));
      const drawW = Math.max(1, Math.round(natW * scale));
      const drawH = Math.max(1, Math.round(natH * scale));

      const canvas = document.createElement('canvas');
      const isSideways = rotation === 90 || rotation === 270;
      canvas.width = isSideways ? drawH : drawW;
      canvas.height = isSideways ? drawW : drawH;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);

      const cw = canvas.width;
      const ch = canvas.height;

      if (filter === 'bw' || filter === 'grayscale' || filter === 'contrast') {
        const imgData = ctx.getImageData(0, 0, cw, ch);
        const data = imgData.data;

        if (filter === 'bw') {
          // Block-adaptive document binarization (handles shadows/uneven lighting cleanly)
          const pixelCount = cw * ch;
          const lum = new Float32Array(pixelCount);
          const grid = 16;
          const tileMax = new Float32Array(grid * grid);
          const tileSum = new Float32Array(grid * grid);
          const tileCnt = new Int32Array(grid * grid);

          for (let y = 0; y < ch; y++) {
            const gy = Math.min(grid - 1, Math.floor((y * grid) / ch));
            const rowOff = y * cw;
            for (let x = 0; x < cw; x++) {
              const i = rowOff + x;
              const p = i * 4;
              const gray = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
              lum[i] = gray;
              const gx = Math.min(grid - 1, Math.floor((x * grid) / cw));
              const gi = gy * grid + gx;
              if (gray > tileMax[gi]) tileMax[gi] = gray;
              tileSum[gi] += gray;
              tileCnt[gi] += 1;
            }
          }

          const tileBg = new Float32Array(grid * grid);
          for (let gi = 0; gi < grid * grid; gi++) {
            const mean = tileCnt[gi] > 0 ? tileSum[gi] / tileCnt[gi] : 200;
            tileBg[gi] = Math.max(90, tileMax[gi] * 0.68 + mean * 0.32);
          }

          for (let y = 0; y < ch; y++) {
            const fy = ((y + 0.5) * grid) / ch - 0.5;
            const gy0 = Math.max(0, Math.min(grid - 1, Math.floor(fy)));
            const gy1 = Math.max(0, Math.min(grid - 1, gy0 + 1));
            const wy = Math.max(0, Math.min(1, fy - gy0));
            const rowOff = y * cw;

            for (let x = 0; x < cw; x++) {
              const fx = ((x + 0.5) * grid) / cw - 0.5;
              const gx0 = Math.max(0, Math.min(grid - 1, Math.floor(fx)));
              const gx1 = Math.max(0, Math.min(grid - 1, gx0 + 1));
              const wx = Math.max(0, Math.min(1, fx - gx0));

              const bg0 = tileBg[gy0 * grid + gx0] * (1 - wx) + tileBg[gy0 * grid + gx1] * wx;
              const bg1 = tileBg[gy1 * grid + gx0] * (1 - wx) + tileBg[gy1 * grid + gx1] * wx;
              const localBg = bg0 * (1 - wy) + bg1 * wy;

              const i = rowOff + x;
              const val = lum[i] < localBg * 0.80 && lum[i] < 210 ? 0 : 255;
              const p = i * 4;
              data[p] = val;
              data[p + 1] = val;
              data[p + 2] = val;
            }
          }
        } else {
          for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];

            if (filter === 'contrast') {
              // Crisp color-preserving contrast & white-point enhancement
              data[i] = Math.min(255, Math.max(0, (r - 118) * 1.38 + 132));
              data[i + 1] = Math.min(255, Math.max(0, (g - 118) * 1.38 + 132));
              data[i + 2] = Math.min(255, Math.max(0, (b - 118) * 1.38 + 132));
            } else {
              const gray = 0.299 * r + 0.587 * g + 0.114 * b;
              data[i] = gray;
              data[i + 1] = gray;
              data[i + 2] = gray;
            }
          }
        }
        ctx.putImageData(imgData, 0, 0);
      }

      canvas.toBlob((blob) => resolve(blob || new Blob([], { type: 'image/jpeg' })), 'image/jpeg', 0.9);
    });
  };

  // Process a single scanned page cleanly (zero-copy fast path for clean JPEG/PNG scans)
  const processPageBlobForFormat = async (
    page: ScannedPage,
    targetFormat: DocumentOutputFormat
  ): Promise<Blob> => {
    const isJpeg = page.blob.type === 'image/jpeg';
    const isPng = page.blob.type === 'image/png';
    const canPassThrough =
      page.filter === 'none' &&
      page.rotation === 0 &&
      page.blob.size > 0 &&
      page.blob.size <= PASS_THROUGH_MAX_BYTES &&
      (targetFormat === 'pdf' ? isJpeg || isPng : isJpeg);

    if (canPassThrough) {
      return page.blob;
    }

    const img = new Image();
    let tempUrl: string | null = null;
    const srcUrl =
      page.previewUrl ||
      (typeof URL.createObjectURL === 'function' ? (tempUrl = URL.createObjectURL(page.blob)) : '');

    try {
      await new Promise<void>((res, rej) => {
        img.onload = () => res();
        img.onerror = () => rej(new Error('Unable to read scanned image for processing.'));
        img.src = srcUrl;
      });
      return await applyFilterToCanvas(img, page.filter, page.rotation);
    } finally {
      if (tempUrl) revokeBlobUrl(tempUrl);
    }
  };

  // Generate & Download Document in chosen format (PDF or JPG)
  const handleConvertScannedDocument = async () => {
    if (pages.length === 0) {
      setScanError('Scan or upload at least one page');
      return;
    }

    setScanError(null);
    setIsProcessing(true);
    stopCamera();

    try {
      // Process all pages concurrently for instant multi-page throughput
      const processedBlobs = await Promise.all(
        pages.map((page) => processPageBlobForFormat(page, outputFormat))
      );

      // Format Option 1: Clean High-Resolution JPG Image(s)
      if (outputFormat === 'jpg') {
        const firstBlob = processedBlobs[0];
        const blobUrl = URL.createObjectURL(firstBlob);
        const fileName = buildFinalFilename(customFilename, `scanned_document_${Date.now()}.jpg`, 'jpg');
        const stem = fileName.replace(/\.jpg$/i, '');
        const extraPages: ExtraDownloadPage[] | undefined =
          processedBlobs.length > 1
            ? processedBlobs.map((b, idx) => ({
                url: URL.createObjectURL(b),
                filename: `${stem}_page_${idx + 1}.jpg`,
                size: b.size,
              }))
            : undefined;

        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
        setResult({
          download_url: blobUrl,
          filename: fileName,
          size: firstBlob.size,
          extraPages,
        });
        setResultFormat('jpg');
        toast.success(`Scanned ${processedBlobs.length > 1 ? 'images' : 'image'} ready!`);
        return;
      }

      // Format Option 2: Compile PDF instantaneously in-browser via pdf-lib (zero network upload wait)
      const finalDocName = buildFinalFilename(customFilename, `scanned_document.${outputFormat}`, outputFormat);
      const imageFiles = processedBlobs.map((b, idx) => {
        const isPng = b.type === 'image/png';
        return new File([b], `scanned_page_${idx + 1}.${isPng ? 'png' : 'jpg'}`, {
          type: isPng ? 'image/png' : 'image/jpeg',
        });
      });

      try {
        const localPdf = await imagesToPDFLocally(imageFiles, 'a4', 'small', 'auto', true);
        if (localPdf.pageCount > 0) {
          const pdfBlob = new Blob([localPdf.bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
          const blobUrl = URL.createObjectURL(pdfBlob);
          window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
          setResult({
            download_url: blobUrl,
            filename: finalDocName,
            size: pdfBlob.size,
          });
          setResultFormat('pdf');
          toast.success('Scanned PDF ready in seconds!');
          return;
        }
      } catch {
        // Fallback cleanly to backend compilation for exotic inputs or test mocks
      }

      const fd = new FormData();
      imageFiles.forEach((file) => {
        fd.append('files', file);
      });
      fd.append('custom_filename', finalDocName);

      const pdfRes = await api.post('/pdf/images-to-pdf', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      setResult(pdfRes.data);
      setResultFormat('pdf');
    } catch (err: any) {
      console.error('Scanned document conversion error:', err);
      setScanError(err.response?.data?.detail || err?.message || 'Failed to convert scanned document');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="pt-[66px] sm:pt-[72px] pb-4 sm:pb-6 px-3 sm:px-6 relative z-10 text-slate-900 dark:text-slate-100">
      <div className="max-w-5xl mx-auto">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-2.5 sm:gap-3 mb-3.5">
          <BackToToolsButton
            defaultCategory="pdf"
            onBack={handleTopBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white text-xs sm:text-sm font-semibold transition-all shadow-2xs border border-slate-200/80 dark:border-slate-700/80 cursor-pointer whitespace-nowrap shrink-0"
          />
          <div className="flex items-center gap-1.5 sm:gap-2 text-xs font-semibold px-2.5 sm:px-3 py-1.5 rounded-full bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-800 shadow-2xs whitespace-nowrap shrink-0">
            <Camera className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400 shrink-0" />
            <span className="hidden sm:inline">Document Scanner Studio</span>
            <span className="sm:hidden">Scanner Studio</span>
          </div>
        </div>

        <div className="text-center mb-4">
          <h1
            data-testid="scan-hero-heading"
            className="text-[clamp(1.2rem,5.2vw,1.875rem)] sm:text-3xl font-extrabold text-slate-900 dark:text-white mb-1 tracking-tight inline-flex items-center justify-center gap-1.5 sm:gap-2.5 whitespace-nowrap"
          >
            <span className="shrink-0 leading-none">📷</span>
            <span>Scan &amp; Convert <span className="text-brand-600 dark:text-brand-400">Document</span></span>
          </h1>
          <p className="text-slate-600 dark:text-slate-300 text-xs sm:text-sm max-w-lg mx-auto font-medium">
            Capture physical pages using your camera, preview, and convert into your choice of PDF or Image.
          </p>
        </div>

        <GuestModeBanner className="mb-3.5 sm:mb-4" />

        {scanError && (
          <div className="max-w-xl mx-auto mb-6 p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm font-semibold flex items-center justify-between shadow-2xs">
            <span>{scanError}</span>
            <button
              type="button"
              onClick={() => setScanError(null)}
              className="text-red-400 hover:text-red-700 p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Result Ready View — Pastel Purple & Cool Neutral Aesthetic */}
        {result ? (
          <div
            ref={resultCardRef}
            id="scan-result-card"
            className="max-w-xl mx-auto bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 text-center shadow-xs mb-8 relative overflow-hidden"
          >
            {/* Ambient Subtle Tint */}
            <div className="absolute -top-16 -right-16 w-36 h-36 bg-red-500/[0.02] rounded-full blur-2xl pointer-events-none" />

            <div className="w-16 h-16 bg-emerald-50 text-emerald-700 border border-emerald-200/90 rounded-2xl flex items-center justify-center mx-auto mb-3.5 shadow-2xs">
              <CheckCircle2 className="w-8 h-8 text-emerald-600" />
            </div>
            
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-brand-50 text-brand-700 border border-brand-200/80 mb-3 shadow-2xs">
              <CheckCircle2 className="w-3.5 h-3.5 text-brand-600" />
              <span>Scanned {resultFormat.toUpperCase()} Document Ready</span>
            </div>

            <h3 className="text-xl sm:text-2xl font-black text-slate-900 mb-2">
              Processing Complete!
            </h3>
            <p className="text-slate-600 text-xs sm:text-sm mb-5 max-w-md mx-auto">
              Your {pages.length} scanned page{pages.length > 1 ? 's have' : ' has'} been compiled into a high-resolution <span className="font-bold text-slate-900 uppercase">{resultFormat}</span> document ({(result.size / 1024 / 1024).toFixed(2)} MB).
            </p>

            {/* Quick Metrics Deck */}
            <div className="grid grid-cols-3 gap-2 max-w-sm mx-auto mb-6 text-center text-xs">
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 shadow-2xs">
                <div className="text-[10px] text-slate-400 uppercase font-bold">Pages</div>
                <div className="font-extrabold text-slate-900 mt-0.5">{pages.length}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 shadow-2xs">
                <div className="text-[10px] text-slate-400 uppercase font-bold">Format</div>
                <div className="font-extrabold text-brand-700 uppercase mt-0.5">{resultFormat}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 shadow-2xs">
                <div className="text-[10px] text-slate-400 uppercase font-bold">Size</div>
                <div className="font-extrabold text-slate-900 mt-0.5">{(result.size / 1024 / 1024).toFixed(2)} MB</div>
              </div>
            </div>

            <div className={`flex flex-col ${gate.isSubscriptionLocked ? 'items-stretch max-w-md mx-auto' : 'sm:flex-row items-center justify-center'} gap-3`}>
              {(() => {
                const dlName = buildFinalFilename(customFilename, result.filename || `scanned_document.${resultFormat}`, resultFormat);
                return (
                  <SubscriptionDownloadGate gate={gate} actionLabel="downloading this scanned document">
                    <a
                      href={getDownloadUrlWithToken(result.download_url, dlName)}
                      download={dlName}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white font-bold text-xs sm:text-sm py-3 px-8 rounded-2xl shadow-md shadow-brand-500/25 transition-all hover:scale-[1.01] active:scale-[0.99]"
                    >
                      <Download className="w-4 h-4 flex-shrink-0" />
                      <span>Download {resultFormat.toUpperCase()}</span>
                      <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-white/20 text-white font-bold">
                        {resultFormat}
                      </span>
                    </a>
                  </SubscriptionDownloadGate>
                );
              })()}
              <button
                onClick={() => {
                  revokeBlobUrl(result.download_url);
                  result.extraPages?.forEach((p) => revokeBlobUrl(p.url));
                  setPages((prev) => {
                    prev.forEach((p) => revokeBlobUrl(p.previewUrl));
                    return [];
                  });
                  setResult(null);
                  void startCamera();
                }}
                className={`w-full ${gate.isSubscriptionLocked ? '' : 'sm:w-auto'} inline-flex items-center justify-center gap-2 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs py-3 px-6 rounded-2xl border border-slate-200/90 shadow-2xs transition-all cursor-pointer`}
              >
                <RefreshCw className="w-4 h-4 text-slate-500" />
                <span>Scan New Document</span>
              </button>
            </div>

            {result.extraPages && result.extraPages.length > 1 && !gate.isSubscriptionLocked && (
              <div className="mt-4 pt-4 border-t border-slate-100">
                <p className="text-[11px] font-semibold text-slate-500 mb-2">
                  Download individual scanned JPG pages:
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {result.extraPages.map((pg, idx) => (
                    <a
                      key={pg.filename}
                      href={pg.url}
                      download={pg.filename}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Page {idx + 1}</span>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {/* Live Camera Viewfinder Card */}
            {isCameraActive && (
              <div
                ref={cameraSectionRef}
                data-testid="camera-scanner-card"
                className="w-full max-w-3xl mx-auto bg-slate-950 rounded-3xl p-3.5 sm:p-5 shadow-2xl border border-slate-800 text-white relative overflow-hidden"
                style={{
                  maxWidth: `max(21rem, min(46rem, calc(58dvh * ${Math.max(1, videoSize.width)} / ${Math.max(1, videoSize.height)} + 2.5rem)))`,
                }}
              >
                <div className="flex items-center justify-between mb-3 gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={handleCameraBack}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 active:bg-white/35 text-white text-xs font-semibold backdrop-blur-sm transition-colors cursor-pointer shrink-0"
                      title={pages.length > 0 ? 'Minimize camera to view pages' : 'Back to previous page'}
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Back</span>
                    </button>
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        data-testid="live-scanner-dot"
                        className="relative flex h-2.5 w-2.5 shrink-0"
                        aria-hidden="true"
                      >
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500" />
                      </span>
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-100 hidden sm:inline truncate">
                        Live Document Scanner
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={toggleFacingMode}
                      className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                      title="Switch Camera (Front/Back)"
                    >
                      <SwitchCamera className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleCameraBack}
                      className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                      title={pages.length > 0 ? 'Close camera' : 'Back'}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Viewfinder Video Area — matches live stream aspect ratio 1:1 edge-to-edge */}
                <div
                  data-testid="camera-viewfinder-frame"
                  className="relative w-full mx-auto min-h-[240px] rounded-2xl overflow-hidden bg-black flex items-center justify-center border border-slate-800 shadow-inner"
                  style={{
                    aspectRatio: `${Math.max(1, videoSize.width)} / ${Math.max(1, videoSize.height)}`,
                  }}
                >
                  <video
                    ref={setVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />

                  {/* Camera Starting Spinner */}
                  {isStartingCamera && (
                    <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-xs flex flex-col items-center justify-center text-center p-4 z-20">
                      <Loader2 className="w-8 h-8 text-brand-500 animate-spin mb-2" />
                      <span className="text-sm font-bold text-white">Opening camera feed...</span>
                      <span className="text-xs text-slate-400 mt-1">Please allow camera permissions if prompted</span>
                    </div>
                  )}

                  {/* Live Computer-Vision Item Detection & Alignment Overlay */}
                  {!isStartingCamera && !cameraError && (
                    <CameraScannerOverlay
                      detection={scannerDetection}
                      corners={smoothedCorners}
                      videoSize={videoSize}
                      isSteady={isSteady}
                      stabilityProgress={stabilityProgress}
                      autoCaptureEnabled={true}
                      autoAlignEnabled={true}
                      awaitingNewItem={awaitingNewItem}
                      shutterFlash={shutterFlash}
                      onResetCaptureLock={resetCaptureLock}
                    />
                  )}

                  {lastCaptureToast && (
                    <div
                      data-testid="scanner-capture-toast"
                      className="absolute top-3 left-1/2 -translate-x-1/2 z-30 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-600/95 text-white text-xs font-bold shadow-lg border border-emerald-300/40 backdrop-blur-xs"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{lastCaptureToast}</span>
                    </div>
                  )}
                </div>

                {/* Shutter Capture Button & Auto-Scanner Controls */}
                <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 mt-4 pb-safe">
                  {/* Switch Camera Button (Front/Back) */}
                  <button
                    type="button"
                    onClick={toggleFacingMode}
                    className="px-3.5 py-3 rounded-2xl bg-white/10 hover:bg-white/20 active:bg-white/30 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
                    title="Switch Camera (Front / Back)"
                  >
                    <SwitchCamera className="w-4 h-4 text-brand-400" />
                    <span className="hidden sm:inline">Switch Camera</span>
                  </button>

                  {/* Main Shutter Capture Button */}
                  <button
                    type="button"
                    onClick={() => void manualCapture()}
                    disabled={isStartingCamera}
                    className="bg-brand-600 hover:bg-brand-500 active:scale-95 text-white font-bold text-sm py-4 px-8 sm:py-3.5 sm:px-10 rounded-full shadow-lg shadow-brand-500/40 hover:scale-105 transition-all inline-flex items-center gap-2.5 cursor-pointer disabled:opacity-50 min-h-[52px]"
                  >
                    <Camera className="w-5 h-5" />
                    <span>Capture Page {pages.length + 1}</span>
                  </button>

                  {/* Secondary File Upload */}
                  <label
                    className="px-3.5 py-3 rounded-2xl bg-white/10 hover:bg-white/20 active:bg-white/30 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
                    title="Upload existing photos from device"
                  >
                    <Upload className="w-4 h-4 text-blue-400" />
                    <span className="hidden sm:inline">Upload Photos</span>
                    <input
                      type="file"
                      multiple
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => {
                        if (e.target.files && e.target.files.length > 0) {
                          handleAddNewScannedFiles(Array.from(e.target.files));
                        }
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>
            )}

            {/* Camera Access Fallback Card — ONLY displayed if camera is inactive/blocked and NO pages have been captured yet */}
            {!isCameraActive && pages.length === 0 && (
              <div className="bg-white border-2 border-slate-200/90 rounded-3xl p-6 sm:p-8 text-center max-w-xl mx-auto shadow-sm">
                <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto mb-4">
                  <Camera className="w-8 h-8" />
                </div>
                <h3 className="font-extrabold text-slate-900 text-lg sm:text-xl mb-2">
                  {cameraError ? 'Camera Access Unavailable' : 'Camera Ready'}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mb-6 max-w-md mx-auto leading-relaxed">
                  {cameraError || 'Open the camera to scan a document page, or upload existing photos below.'}
                </p>

                <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => void startCamera()}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white font-bold text-xs py-3 px-6 rounded-2xl shadow-md shadow-brand-500/20 transition-all cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>{cameraError ? 'Retry Camera' : 'Open Camera'}</span>
                  </button>

                  {typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) && (
                    <label
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs py-3 px-6 rounded-2xl shadow-md transition-all cursor-pointer"
                    >
                      <Camera className="w-4 h-4 text-brand-400" />
                      <span>Open Device Camera</span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="sr-only"
                        onChange={(e) => {
                          if (e.target.files && e.target.files.length > 0) {
                            handleAddNewScannedFiles(Array.from(e.target.files));
                          }
                          e.target.value = '';
                        }}
                      />
                    </label>
                  )}

                  <div
                    {...getRootProps()}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs py-3 px-5 rounded-2xl border border-slate-300 shadow-2xs transition-all cursor-pointer"
                  >
                    <input {...getInputProps()} />
                    <Upload className="w-4 h-4 text-slate-500" />
                    <span>Upload Photos</span>
                  </div>
                </div>
              </div>
            )}

            {/* Scanned Pages Grid */}
            {pages.length > 0 && (
              <div ref={scannedSectionRef} className="space-y-6 pt-2">
                {lastCaptureToast && !isCameraActive && (
                  <div
                    data-testid="scanner-capture-toast"
                    className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold shadow-2xs"
                  >
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>{lastCaptureToast} Review your scanned page and convert to download below.</span>
                    </div>
                  </div>
                )}

                <div
                  data-testid="scanned-pages-header"
                  className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/90 shadow-xs"
                >
                  <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-extrabold text-slate-900 text-sm">
                        Scanned Pages ({pages.length})
                      </h3>
                      <p className="text-[11px] text-slate-500 font-medium leading-snug">
                        Reorder, rotate or apply filters below — choose format to download
                      </p>
                    </div>
                  </div>

                  <div
                    data-testid="scanned-pages-actions"
                    className={
                      isCameraActive
                        ? 'flex items-center w-full lg:w-auto'
                        : 'grid grid-cols-2 sm:flex sm:flex-row sm:items-center gap-2 w-full lg:w-auto shrink-0'
                    }
                  >
                    {isCameraActive ? (
                      <span className="text-xs text-emerald-600 font-semibold flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 w-full lg:w-auto whitespace-nowrap">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                        Camera Active
                      </span>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => void startCamera()}
                          className="w-full sm:w-auto text-xs font-bold text-white bg-brand-600 hover:bg-brand-700 px-3 sm:px-3.5 py-2 sm:py-1.5 rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-xs whitespace-nowrap shrink-0"
                        >
                          <Camera className="w-3.5 h-3.5 shrink-0" />
                          <span>Add with Camera</span>
                        </button>
                        <label
                          htmlFor="add-more-scans-file"
                          className="w-full sm:w-auto text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200/80 px-3 py-2 sm:py-1.5 rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Upload className="w-3.5 h-3.5 shrink-0" />
                          <span>Upload Photos</span>
                        </label>
                        <input
                          id="add-more-scans-file"
                          type="file"
                          multiple
                          accept="image/*"
                          className="sr-only"
                          onChange={(e) => {
                            if (e.target.files && e.target.files.length > 0) {
                              handleAddNewScannedFiles(Array.from(e.target.files));
                            }
                            e.target.value = '';
                          }}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setPages((prev) => {
                              prev.forEach((p) => revokeBlobUrl(p.previewUrl));
                              return [];
                            })
                          }
                          className="col-span-2 sm:col-span-1 w-full sm:w-auto text-xs font-semibold text-rose-600 hover:text-rose-700 bg-rose-50/70 sm:bg-transparent hover:bg-rose-50 border border-rose-200/80 sm:border-transparent px-2.5 py-1.5 rounded-xl inline-flex items-center justify-center transition-colors cursor-pointer whitespace-nowrap shrink-0"
                          title="Clear all pages"
                        >
                          Clear
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 sm:gap-4">
                  {pages.map((p, idx) => (
                    <div
                      key={p.id}
                      className="bg-white border border-slate-200/90 rounded-2xl p-3 shadow-xs hover:shadow-md transition-all flex flex-col justify-between"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                          Page {idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            deletePage(p.id);
                          }}
                          className="text-slate-400 hover:text-rose-600 p-1 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                          title="Delete page"
                          aria-label={`Delete page ${idx + 1}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Image Preview with Filter */}
                      <div className="aspect-[3/4] bg-slate-100 rounded-xl overflow-hidden flex items-center justify-center relative select-none">
                        <img
                          src={p.previewUrl}
                          alt={`Scanned page ${idx + 1}`}
                          className={`w-full h-full object-contain transition-transform duration-200 ${
                            p.filter === 'bw'
                              ? 'contrast-200 grayscale brightness-125'
                              : p.filter === 'contrast'
                              ? 'contrast-150 brightness-105'
                              : p.filter === 'grayscale'
                              ? 'grayscale'
                              : ''
                          }`}
                          style={{ transform: `rotate(${p.rotation}deg)` }}
                        />
                      </div>

                      {/* Filter Presets Pill Switcher */}
                      <div className="flex items-center justify-center gap-1 mt-2.5 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() =>
                            setPages((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, filter: 'none' } : item))
                            )
                          }
                          className={`text-[9px] px-1.5 py-0.5 rounded font-semibold cursor-pointer ${
                            p.filter === 'none' ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          Color
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPages((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, filter: 'contrast' } : item))
                            )
                          }
                          className={`text-[9px] px-1.5 py-0.5 rounded font-semibold cursor-pointer ${
                            p.filter === 'contrast' ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          Enhanced
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPages((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, filter: 'bw' } : item))
                            )
                          }
                          className={`text-[9px] px-1.5 py-0.5 rounded font-semibold cursor-pointer ${
                            p.filter === 'bw' ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          B&W
                        </button>
                      </div>

                      {/* Navigation & Rotation Toolbar */}
                      <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-slate-500 mt-2">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => movePage(idx, idx - 1)}
                          className="p-1 rounded hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                          title="Move Left"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => rotatePage(idx)}
                          className="p-1 rounded hover:bg-blue-50 hover:text-blue-600 cursor-pointer"
                          title="Rotate 90°"
                        >
                          <RotateCw className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === pages.length - 1}
                          onClick={() => movePage(idx, idx + 1)}
                          className="p-1 rounded hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                          title="Move Right"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Choose Output Format Section */}
                <div className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 mb-3.5">
                    <div className="min-w-0 flex-1">
                      <h4 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                        <FileText className="w-4 h-4 text-brand-600 flex-shrink-0" />
                        <span>Choose Format to Convert Document</span>
                      </h4>
                      <p className="text-xs text-slate-500 font-medium mt-0.5">
                        Select which format you want to export your captured document into
                      </p>
                    </div>
                    <span className="self-start sm:self-auto shrink-0 flex-shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-brand-50 text-brand-700 border border-brand-200/90 shadow-2xs">
                      <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Target:</span>
                      <span className="text-xs font-black text-brand-700 uppercase tracking-wide">{outputFormat}</span>
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* PDF */}
                    <button
                      type="button"
                      onClick={() => handleFormatChange('pdf')}
                      className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        outputFormat === 'pdf'
                          ? 'bg-brand-50/90 border-brand-500 ring-2 ring-brand-500/25 shadow-sm'
                          : 'bg-slate-50/70 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-brand-100 text-brand-700">
                          PDF
                        </span>
                        {outputFormat === 'pdf' && <CheckCircle2 className="w-4 h-4 text-brand-600" />}
                      </div>
                      <div className="font-bold text-xs text-slate-900">PDF Document</div>
                      <div className="text-[10px] text-slate-500 mt-0.5">High-res & Searchable</div>
                    </button>

                    {/* Clean Image */}
                    <button
                      type="button"
                      onClick={() => handleFormatChange('jpg')}
                      className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        outputFormat === 'jpg'
                          ? 'bg-brand-50/90 border-brand-500 ring-2 ring-brand-500/25 shadow-sm'
                          : 'bg-slate-50/70 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-amber-100 text-amber-700">
                          JPG
                        </span>
                        {outputFormat === 'jpg' && <CheckCircle2 className="w-4 h-4 text-brand-600" />}
                      </div>
                      <div className="font-bold text-xs text-slate-900">Clean Image</div>
                      <div className="text-[10px] text-slate-500 mt-0.5">Enhanced photo</div>
                    </button>
                  </div>

                  {/* Custom Output Name */}
                  <div className="mt-4 pt-4 border-t border-slate-100">
                    <CustomOutputNameField
                      value={customFilename}
                      onChange={setCustomFilename}
                      extension={outputFormat}
                      defaultName={`scanned_document.${outputFormat}`}
                      placeholder={`scanned_document.${outputFormat}`}
                      onResetDefault={() => setCustomFilename(`scanned_document.${outputFormat}`)}
                    />
                  </div>
                </div>

                {/* Bottom Action Bar (rendered in normal document flow below options to prevent overlapping fields) */}
                <div
                  data-testid="scan-action-bar"
                  className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-3.5 sm:p-4 shadow-sm max-w-xl mx-auto flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-4"
                >
                  <div className="text-xs text-slate-600 text-center sm:text-left">
                    <span className="font-bold text-slate-900">{pages.length} Page{pages.length > 1 ? 's' : ''}</span> • Converting to <span className="font-bold uppercase text-brand-600">{outputFormat}</span>
                  </div>

                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={handleConvertScannedDocument}
                    className="w-full sm:w-auto justify-center bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white font-semibold text-xs py-2.5 px-6 rounded-xl shadow-md shadow-brand-500/20 hover:shadow-lg transition-all cursor-pointer inline-flex items-center gap-2 disabled:opacity-50 whitespace-nowrap"
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Converting to {outputFormat.toUpperCase()}...</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-4 h-4" />
                        <span>Convert to {outputFormat.toUpperCase()}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <ConfirmDialog
        isOpen={showDiscardConfirm}
        title="Discard Scanned Pages?"
        description={
          <>
            You have{' '}
            <span className="font-bold text-slate-900 dark:text-white">{pages.length}</span>{' '}
            scanned page{pages.length > 1 ? 's' : ''} that will be discarded. Are you sure you want to go back?
          </>
        }
        confirmLabel="Discard & Go Back"
        cancelLabel="Keep Scanning"
        variant="danger"
        onConfirm={handleConfirmDiscardAndLeave}
        onCancel={() => setShowDiscardConfirm(false)}
      />
    </div>
  );
};

export default ScanToPDFToolPage;
