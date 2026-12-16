import React, { useState, useRef, useEffect, useCallback, Suspense } from 'react';
import { useLocation, Link, useNavigate } from 'react-router-dom';
import { Home, Wrench, MessageSquare, User, Upload } from 'lucide-react';
import { useAutoCameraScanner } from '@/hooks/useAutoCameraScanner';
import type { AlignedCaptureResult } from '@/utils/documentScanner';

const MobileCameraModal = React.lazy(() =>
  import('./navbar/MobileCameraModal').then((m) => ({ default: m.MobileCameraModal }))
);
const MobileQuickUploadSheet = React.lazy(() =>
  import('./navbar/MobileQuickUploadSheet').then((m) => ({ default: m.MobileQuickUploadSheet }))
);
import {
  registerCameraStream,
  releaseStreamTracks,
  stopAllActiveCameraStreams,
} from '@/utils/cameraStream';

export const ResponsiveBottomNav: React.FC = () => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedFileForConvert, setSelectedFileForConvert] = useState<File | null>(null);
  const [selectedFilesForConvert, setSelectedFilesForConvert] = useState<File[]>([]);

  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [activeFacingMode, setActiveFacingMode] = useState<'environment' | 'user'>('environment');
  const [capturedPhoto, setCapturedPhoto] = useState<string | null>(null);
  const [capturedFile, setCapturedFile] = useState<File | null>(null);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraRequestIdRef = useRef(0);
  const isMountedRef = useRef(true);
  const isSubmittingRef = useRef(false);

  const handleMobileCaptureComplete = useCallback((captured: AlignedCaptureResult) => {
    cameraRequestIdRef.current += 1;
    setCapturedPhoto(captured.dataUrl);
    setCapturedFile(new File([captured.blob], `camera_scan_${Date.now()}.jpg`, { type: 'image/jpeg' }));
    releaseStreamTracks(streamRef.current, videoRef.current);
    streamRef.current = null;
  }, []);

  const {
    detection,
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
    isActive: !pathname.startsWith('/admin') && cameraModalOpen && !capturedPhoto && !cameraError && !cameraLoading,
    autoCaptureEnabled: true,
    autoAlignEnabled: true,
    onCapture: handleMobileCaptureComplete,
  });

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      cameraRequestIdRef.current += 1;
      releaseStreamTracks(streamRef.current, videoRef.current);
      stopAllActiveCameraStreams(videoRef.current);
      streamRef.current = null;
    };
  }, []);

  if (pathname.startsWith('/admin')) {
    return null;
  }

  const leftNavItems = [
    { to: '/', label: 'Home', icon: <Home className="w-[18px] h-[18px]" />, active: pathname === '/' },
    {
      to: '/tools',
      label: 'Tools',
      icon: <Wrench className="w-[18px] h-[18px]" />,
      active: pathname.startsWith('/tools') && !pathname.startsWith('/tools/ai/ask'),
    },
  ];

  const rightNavItems = [
    {
      to: '/tools/ai/ask',
      label: 'AI Chat',
      icon: <MessageSquare className="w-[18px] h-[18px]" />,
      active: pathname.startsWith('/tools/ai/ask') || pathname === '/ai-analyser' || pathname === '/ai-analyzer',
    },
    {
      to: '/dashboard/settings',
      label: 'Profile',
      icon: <User className="w-[18px] h-[18px]" />,
      active: pathname.startsWith('/dashboard') || pathname === '/m/profile',
    },
  ];

  const startCamera = async (facing: 'environment' | 'user' = activeFacingMode) => {
    const requestId = ++cameraRequestIdRef.current;
    setCameraLoading(true);
    setCameraError(null);
    setCapturedPhoto(null);
    setCapturedFile(null);

    releaseStreamTracks(streamRef.current, videoRef.current);
    streamRef.current = null;

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Camera access is not supported by your browser or connection.');
      }

      const constraintsList: MediaStreamConstraints[] = [
        { video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false },
        { video: { facingMode: facing }, audio: false },
        { video: true, audio: false },
      ];

      let stream: MediaStream | null = null;
      let lastErr: unknown = null;
      for (const constraints of constraintsList) {
        try {
          stream = await navigator.mediaDevices.getUserMedia(constraints);
          break;
        } catch (err) {
          lastErr = err;
        }
      }

      if (!stream) {
        throw lastErr || new Error('No video stream available.');
      }

      registerCameraStream(stream);

      if (!isMountedRef.current || requestId !== cameraRequestIdRef.current) {
        releaseStreamTracks(stream, null);
        return;
      }

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      if (!isMountedRef.current || requestId !== cameraRequestIdRef.current) {
        releaseStreamTracks(stream, videoRef.current);
        streamRef.current = null;
        return;
      }
      setCameraLoading(false);
    } catch (err: any) {
      if (!isMountedRef.current || requestId !== cameraRequestIdRef.current) {
        return;
      }
      console.warn('Camera stream could not be started:', err);
      setCameraLoading(false);
      const errName = err?.name || '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setCameraError(
          'Camera permission was blocked. Tap "Try Again" after granting access in your browser bar, or tap the button below to take a photo using your device camera.'
        );
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setCameraError(
          'No camera device found on this machine. You can take a photo using your device camera app or choose an existing document image.'
        );
      } else {
        setCameraError('Camera access unavailable or unsupported. Tap Try Again or use your device camera app.');
      }
    }
  };

  const stopCamera = () => {
    cameraRequestIdRef.current += 1;
    releaseStreamTracks(streamRef.current, videoRef.current);
    stopAllActiveCameraStreams(videoRef.current);
    streamRef.current = null;
    setCameraModalOpen(false);
    setCameraLoading(false);
    setCapturedPhoto(null);
    setCapturedFile(null);
    setCameraError(null);
  };

  const capturePhoto = () => {
    void manualCapture();
  };

  const handleUseCapturedPhoto = () => {
    if (isSubmittingRef.current || !capturedFile) return;
    isSubmittingRef.current = true;
    stopCamera();
    navigate('/tools/pdf/scan', {
      state: { capturedFile, from: pathname + (window.location.search || '') },
    });
    setTimeout(() => {
      isSubmittingRef.current = false;
    }, 1000);
  };

  const handleCameraCaptureFallback = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && !isSubmittingRef.current) {
      isSubmittingRef.current = true;
      setModalOpen(false);
      navigate('/tools/pdf/scan', {
        state: { capturedFile: file, from: pathname + (window.location.search || '') },
      });
      setTimeout(() => {
        isSubmittingRef.current = false;
      }, 1000);
    }
    e.target.value = '';
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      const fileList = Array.from(files);
      setSelectedFileForConvert(fileList[0]);
      setSelectedFilesForConvert(fileList);
      setModalOpen(true);
    }
    e.target.value = '';
  };

  return (
    <>
      <input
        id="mobile-camera-capture"
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        onChange={handleCameraCaptureFallback}
        aria-label="Capture from camera fallback"
      />
      <input
        id="mobile-file-browse"
        type="file"
        multiple
        accept="*/*"
        className="sr-only"
        onChange={handleFileSelect}
        aria-label="Select files from device"
      />

      {cameraModalOpen && (
        <Suspense fallback={null}>
          <MobileCameraModal
            open={cameraModalOpen}
            capturedPhoto={capturedPhoto}
            cameraLoading={cameraLoading}
            cameraError={cameraError}
            shutterFlash={shutterFlash}
            activeFacingMode={activeFacingMode}
            videoRef={videoRef}
            scannerState={{
              detection,
              corners: smoothedCorners,
              videoSize,
              isSteady,
              stabilityProgress,
              awaitingNewItem,
            }}
            onResetCaptureLock={resetCaptureLock}
            onToggleFacingMode={() => {
              const next = activeFacingMode === 'environment' ? 'user' : 'environment';
              setActiveFacingMode(next);
              startCamera(next);
            }}
            onStopCamera={stopCamera}
            onRetryCamera={(facing) => startCamera(facing)}
            onCapturePhoto={capturePhoto}
            onRetakePhoto={() => {
              setCapturedPhoto(null);
              setCapturedFile(null);
              resetCaptureLock();
              startCamera(activeFacingMode);
            }}
            onUseCapturedPhoto={handleUseCapturedPhoto}
          />
        </Suspense>
      )}

      {modalOpen && (
        <Suspense fallback={null}>
          <MobileQuickUploadSheet
            open={modalOpen}
            selectedFile={selectedFileForConvert}
            selectedFiles={selectedFilesForConvert}
            pathname={pathname}
            onClose={() => setModalOpen(false)}
            onClearFile={() => {
              setSelectedFileForConvert(null);
              setSelectedFilesForConvert([]);
            }}
            onOpenCamera={() => {
              setModalOpen(false);
              setCameraModalOpen(true);
              startCamera(activeFacingMode);
            }}
            onNavigate={(path, state) => navigate(path, state ? { state } : undefined)}
          />
        </Suspense>
      )}

      <nav
        id="responsive-bottom-nav"
        aria-label="Mobile Navigation Bar"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 overflow-visible"
      >
        <div className="absolute inset-0 bg-white/95 dark:bg-slate-950/95 backdrop-blur-xl border-t border-slate-200/90 dark:border-slate-800/90 shadow-xl pointer-events-none" />

        <div className="relative z-10 flex items-center justify-around max-w-lg mx-auto px-2 py-1 safe-area-pb">
          {leftNavItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={`flex flex-col items-center justify-center flex-1 py-1 px-1.5 rounded-xl text-xs font-medium transition-all ${
                item.active
                  ? 'text-slate-900 dark:text-white font-bold'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <div className={`p-0.5 rounded-lg ${item.active ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white' : ''}`}>
                {item.icon}
              </div>
              <span className="text-[10px] leading-tight mt-0.5 tracking-tight font-medium">{item.label}</span>
            </Link>
          ))}

          <div className="flex items-center justify-center flex-1 px-1 -my-1 relative -top-1.5 z-20">
            <div className="p-1 rounded-full bg-white dark:bg-slate-900 shadow-md shadow-slate-900/10 ring-1 ring-slate-200/80 dark:ring-slate-700/80">
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="w-11 h-11 rounded-full bg-gradient-to-tr from-slate-900 to-slate-800 text-white flex items-center justify-center shadow-md shadow-slate-900/30 active:scale-95 hover:shadow-slate-900/45 transition-all cursor-pointer group"
                aria-label="Upload and Scan Files"
                id="mobile-center-add-btn"
              >
                <Upload className="w-6 h-6 stroke-[2.2] group-hover:-translate-y-0.5 transition-transform duration-200" />
              </button>
            </div>
          </div>

          {rightNavItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={`flex flex-col items-center justify-center flex-1 py-1 px-1.5 rounded-xl text-xs font-medium transition-all ${
                item.active
                  ? 'text-slate-900 dark:text-white font-bold'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <div className={`p-0.5 rounded-lg ${item.active ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white' : ''}`}>
                {item.icon}
              </div>
              <span className="text-[10px] leading-tight mt-0.5 tracking-tight font-medium">{item.label}</span>
            </Link>
          ))}
        </div>
      </nav>
    </>
  );
};

export default ResponsiveBottomNav;
