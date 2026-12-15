import React from 'react';
import { AnimatePresence } from 'framer-motion';
import {
  Camera,
  CameraOff,
  Upload,
  X,
  ArrowRight,
  SwitchCamera,
  RotateCcw,
  Check,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import { CameraScannerOverlay } from '@/components/common/CameraScannerOverlay';
import type { DetectionResult, QuadCorners } from '@/utils/documentScanner';

export interface MobileScannerState {
  detection: DetectionResult;
  corners: QuadCorners | null;
  videoSize: { width: number; height: number };
  isSteady: boolean;
  stabilityProgress: number;
  awaitingNewItem: boolean;
}

interface MobileCameraModalProps {
  open: boolean;
  capturedPhoto: string | null;
  cameraLoading: boolean;
  cameraError: string | null;
  shutterFlash: boolean;
  activeFacingMode: 'environment' | 'user';
  videoRef: React.RefObject<HTMLVideoElement | null>;
  onToggleFacingMode: () => void;
  onStopCamera: () => void;
  onRetryCamera: (facing: 'environment' | 'user') => void;
  onCapturePhoto: () => void;
  onRetakePhoto: () => void;
  onUseCapturedPhoto: () => void;
  scannerState?: MobileScannerState;
  onResetCaptureLock?: () => void;
}

export const MobileCameraModal: React.FC<MobileCameraModalProps> = ({
  open,
  capturedPhoto,
  cameraLoading,
  cameraError,
  shutterFlash,
  activeFacingMode,
  videoRef,
  onToggleFacingMode,
  onStopCamera,
  onRetryCamera,
  onCapturePhoto,
  onRetakePhoto,
  onUseCapturedPhoto,
  scannerState,
  onResetCaptureLock,
}) => (
  <AnimatePresence>
    {open && (
      <div className="fixed inset-0 z-[100] bg-slate-950 flex flex-col justify-between text-white">
        <div className="p-4 flex items-center justify-between z-10 bg-gradient-to-b from-black/80 to-transparent">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
            <span className="text-xs font-bold tracking-wider uppercase text-emerald-400">
              {capturedPhoto ? 'Scan Preview' : 'Live Camera Scanner'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {!capturedPhoto && !cameraError && (
              <button
                type="button"
                onClick={onToggleFacingMode}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 text-white transition-all cursor-pointer"
                title="Switch camera"
                aria-label="Switch camera"
              >
                <SwitchCamera className="w-5 h-5" />
              </button>
            )}
            <button
              type="button"
              onClick={onStopCamera}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 text-white transition-all cursor-pointer"
              title="Close camera"
              aria-label="Close camera"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 relative flex items-center justify-center overflow-hidden bg-black">
          {shutterFlash && (
            <div className="absolute inset-0 bg-white z-50 pointer-events-none transition-opacity duration-200" />
          )}

          {cameraLoading && (
            <div className="flex flex-col items-center gap-3 text-slate-400">
              <div className="w-8 h-8 border-3 border-violet-500 border-t-transparent rounded-full animate-spin" />
              <p className="text-xs font-medium">Opening camera stream...</p>
            </div>
          )}

          {cameraError && (
            <div className="p-6 max-w-sm text-center z-20">
              <div className="w-14 h-14 bg-rose-500/15 border border-rose-500/30 text-rose-400 rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-lg">
                <CameraOff className="w-7 h-7" />
              </div>
              <h4 className="text-base font-bold text-white mb-1">Camera Permission Required</h4>
              <p className="text-xs text-slate-300 leading-relaxed mb-4 max-w-xs mx-auto">{cameraError}</p>

              <div className="flex flex-col gap-2.5 items-center w-full max-w-xs mx-auto">
                <button
                  type="button"
                  onClick={() => onRetryCamera(activeFacingMode)}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 active:scale-95 text-white text-xs font-bold shadow-lg shadow-violet-600/30 transition-all cursor-pointer w-full"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Try Again / Grant Access</span>
                </button>

                <label
                  htmlFor="mobile-camera-capture"
                  onClick={onStopCamera}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white text-xs font-bold shadow-lg shadow-emerald-600/30 transition-all cursor-pointer w-full"
                >
                  <Camera className="w-4 h-4" />
                  <span>Take Photo with Camera App</span>
                </label>

                <label
                  htmlFor="mobile-file-browse"
                  onClick={onStopCamera}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2 rounded-xl text-slate-400 hover:text-white text-xs font-medium transition-all cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Choose Photo from Device</span>
                </label>
              </div>

              <div className="mt-4 p-2.5 rounded-lg bg-black/40 border border-slate-800 text-[11px] text-slate-400 max-w-xs mx-auto flex items-start gap-2 text-left">
                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>Tip: Click the lock icon in your browser address bar to allow Camera permission.</span>
              </div>
            </div>
          )}

          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`w-full h-full object-cover ${capturedPhoto || cameraError || cameraLoading ? 'hidden' : 'block'}`}
          />

          {capturedPhoto && (
            <img src={capturedPhoto} alt="Captured document scan" className="w-full h-full object-contain" />
          )}

          {!capturedPhoto && !cameraError && !cameraLoading && (
            scannerState ? (
              <CameraScannerOverlay
                detection={scannerState.detection}
                corners={scannerState.corners}
                videoSize={scannerState.videoSize}
                isSteady={scannerState.isSteady}
                stabilityProgress={scannerState.stabilityProgress}
                autoCaptureEnabled={true}
                autoAlignEnabled={true}
                awaitingNewItem={scannerState.awaitingNewItem}
                shutterFlash={false}
                onResetCaptureLock={onResetCaptureLock}
              />
            ) : (
              <div className="absolute inset-8 sm:inset-16 border-2 border-dashed border-violet-400/60 rounded-2xl pointer-events-none flex flex-col justify-between p-4">
                <div className="flex justify-between items-center text-[10px] text-violet-300 font-mono bg-black/60 px-2.5 py-1 rounded-md self-start backdrop-blur-xs">
                  <span>Align document inside frame</span>
                </div>
                <div className="flex justify-between items-center text-[10px] text-slate-400 font-mono bg-black/60 px-2.5 py-1 rounded-md self-end backdrop-blur-xs">
                  <span>Hold steady</span>
                </div>
              </div>
            )
          )}
        </div>

        <div className="p-6 pb-10 bg-gradient-to-t from-black/95 via-black/80 to-transparent flex flex-col items-center justify-center gap-3">
          {!capturedPhoto ? (
            <div className="flex flex-col items-center gap-2.5">
              <button
                type="button"
                onClick={
                  cameraError
                    ? () => {
                      const input = document.getElementById('mobile-camera-capture') as HTMLInputElement | null;
                      input?.click();
                    }
                    : onCapturePhoto
                }
                disabled={cameraLoading}
                className="w-20 h-20 rounded-full border-[5px] border-white/95 bg-white/20 p-1 flex items-center justify-center shadow-2xl shadow-black/80 hover:scale-105 active:scale-90 transition-all cursor-pointer backdrop-blur-sm group disabled:opacity-50"
                aria-label="Take document photo"
                title="Take document photo"
                id="scanner-shutter-btn"
              >
                <div className="w-14 h-14 rounded-full bg-white group-hover:scale-95 group-active:scale-90 transition-transform shadow-md flex items-center justify-center">
                  <div className="w-11 h-11 rounded-full border-2 border-slate-300 flex items-center justify-center">
                    <Camera className="w-5 h-5 text-slate-700" />
                  </div>
                </div>
              </button>
              <p className="text-[11px] text-slate-300 font-medium tracking-wide">
                {cameraError ? 'Tap rounded button to take photo' : 'Tap shutter to take document photo'}
              </p>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 w-full max-w-sm">
              <div className="flex items-center justify-center gap-6">
                <div className="flex flex-col items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onRetakePhoto}
                    className="w-14 h-14 rounded-full bg-white/15 hover:bg-white/25 active:scale-90 text-white flex items-center justify-center shadow-lg transition-all cursor-pointer border border-white/20 group"
                    title="Retake photo"
                    aria-label="Retake photo"
                  >
                    <RotateCcw className="w-6 h-6 group-hover:-rotate-45 transition-transform" />
                  </button>
                  <span className="text-[10px] font-semibold text-slate-300 uppercase tracking-wider">Retake</span>
                </div>

                <div className="flex flex-col items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onUseCapturedPhoto}
                    className="w-20 h-20 rounded-full bg-gradient-to-tr from-emerald-500 via-green-500 to-teal-400 text-white p-1 flex items-center justify-center shadow-2xl shadow-emerald-500/50 hover:scale-105 active:scale-90 ring-4 ring-white/30 transition-all cursor-pointer group"
                    title="Submit and Use Document Photo"
                    aria-label="Submit and Use Document Photo"
                    id="scanner-submit-photo-btn"
                  >
                    <div className="w-14 h-14 rounded-full bg-white/20 flex items-center justify-center group-hover:scale-95 transition-transform">
                      <Check className="w-8 h-8 text-white stroke-[3.5] drop-shadow" />
                    </div>
                  </button>
                  <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider">Submit Photo</span>
                </div>

                <div className="flex flex-col items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onUseCapturedPhoto}
                    className="w-14 h-14 rounded-full bg-violet-600 hover:bg-violet-500 active:scale-90 text-white flex items-center justify-center shadow-lg shadow-violet-500/40 transition-all cursor-pointer border border-violet-400/30 group"
                    title="Proceed to PDF Scan Studio"
                    aria-label="Proceed to PDF Scan Studio"
                  >
                    <ArrowRight className="w-6 h-6 group-hover:translate-x-0.5 transition-transform" />
                  </button>
                  <span className="text-[10px] font-semibold text-violet-300 uppercase tracking-wider">Create PDF</span>
                </div>
              </div>

              <p className="text-[11px] text-slate-300 font-medium">Document photo ready • Tap green circle to submit</p>
            </div>
          )}
        </div>
      </div>
    )}
  </AnimatePresence>
);
