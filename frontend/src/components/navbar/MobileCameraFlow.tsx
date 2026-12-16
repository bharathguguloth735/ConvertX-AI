import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useAutoCameraScanner } from '@/hooks/useAutoCameraScanner';
import type { AlignedCaptureResult } from '@/utils/documentScanner';
import { MobileCameraModal } from './MobileCameraModal';
import {
  registerCameraStream,
  releaseStreamTracks,
  stopAllActiveCameraStreams,
} from '@/utils/cameraStream';

interface MobileCameraFlowProps {
  open: boolean;
  onClose: () => void;
  onComplete: (file: File) => void;
}

export const MobileCameraFlow: React.FC<MobileCameraFlowProps> = ({
  open,
  onClose,
  onComplete,
}) => {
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
    isActive: open && !capturedPhoto && !cameraError && !cameraLoading,
    autoCaptureEnabled: true,
    autoAlignEnabled: true,
    onCapture: handleMobileCaptureComplete,
  });

  const startCamera = useCallback(async (facing: 'environment' | 'user' = 'environment') => {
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
  }, []);

  const stopCamera = useCallback(() => {
    cameraRequestIdRef.current += 1;
    releaseStreamTracks(streamRef.current, videoRef.current);
    stopAllActiveCameraStreams(videoRef.current);
    streamRef.current = null;
    setCameraLoading(false);
    setCapturedPhoto(null);
    setCapturedFile(null);
    setCameraError(null);
    onClose();
  }, [onClose]);

  useEffect(() => {
    isMountedRef.current = true;
    if (open) {
      setActiveFacingMode('environment');
      void startCamera('environment');
    }
    return () => {
      isMountedRef.current = false;
      cameraRequestIdRef.current += 1;
      releaseStreamTracks(streamRef.current, videoRef.current);
      stopAllActiveCameraStreams(videoRef.current);
      streamRef.current = null;
    };
  }, [open, startCamera]);

  const handleUseCapturedPhoto = () => {
    if (isSubmittingRef.current || !capturedFile) return;
    isSubmittingRef.current = true;
    const file = capturedFile;
    stopCamera();
    onComplete(file);
    setTimeout(() => {
      isSubmittingRef.current = false;
    }, 1000);
  };

  return (
    <MobileCameraModal
      open={open}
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
        void startCamera(next);
      }}
      onStopCamera={stopCamera}
      onRetryCamera={(facing) => void startCamera(facing)}
      onCapturePhoto={() => void manualCapture()}
      onRetakePhoto={() => {
        setCapturedPhoto(null);
        setCapturedFile(null);
        resetCaptureLock();
        void startCamera(activeFacingMode);
      }}
      onUseCapturedPhoto={handleUseCapturedPhoto}
    />
  );
};
