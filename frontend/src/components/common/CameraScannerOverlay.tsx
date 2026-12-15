import React from 'react';
import { DetectionResult, QuadCorners } from '@/utils/documentScanner';

export interface CameraScannerOverlayProps {
  detection: DetectionResult;
  corners: QuadCorners | null;
  videoSize: { width: number; height: number };
  isSteady: boolean;
  stabilityProgress: number;
  autoCaptureEnabled: boolean;
  autoAlignEnabled: boolean;
  awaitingNewItem?: boolean;
  shutterFlash?: boolean;
  onResetCaptureLock?: () => void;
}

/**
 * Renders live quadrilateral detection bounds, spotlight mask, auto-alignment guidance,
 * and auto-capture lock progress directly over an `object-cover` `<video>` viewfinder.
 */
export const CameraScannerOverlay: React.FC<CameraScannerOverlayProps> = ({
  detection,
  corners,
  videoSize,
  isSteady,
  stabilityProgress,
  autoCaptureEnabled,
  autoAlignEnabled,
  awaitingNewItem = false,
  shutterFlash = false,
  onResetCaptureLock,
}) => {
  const vw = Math.max(1, videoSize.width);
  const vh = Math.max(1, videoSize.height);

  const isAligned = detection.detected && detection.alignmentIssue === 'none';
  const isLocking = autoCaptureEnabled && isAligned && isSteady && !awaitingNewItem;
  const pct = Math.round(Math.min(1, Math.max(0, stabilityProgress)) * 100);

  const pixelPts = corners
    ? corners.map((pt) => ({
        x: pt.x * vw,
        y: pt.y * vh,
      }))
    : null;

  const polygonStr = pixelPts ? pixelPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ') : '';
  const outerPath = `M 0 0 H ${vw} V ${vh} H 0 Z`;
  const innerPath = pixelPts
    ? `M ${pixelPts[0].x.toFixed(1)} ${pixelPts[0].y.toFixed(1)} ` +
      `L ${pixelPts[1].x.toFixed(1)} ${pixelPts[1].y.toFixed(1)} ` +
      `L ${pixelPts[2].x.toFixed(1)} ${pixelPts[2].y.toFixed(1)} ` +
      `L ${pixelPts[3].x.toFixed(1)} ${pixelPts[3].y.toFixed(1)} Z`
    : '';

  const strokeColor = awaitingNewItem
    ? '#34d399'
    : isLocking || isAligned
    ? '#10b981'
    : detection.detected
    ? '#f59e0b'
    : '#f87171';

  const borderClass = awaitingNewItem
    ? 'border-emerald-400/90 shadow-[0_0_24px_rgba(16,185,129,0.28)]'
    : isLocking || isAligned
    ? 'border-emerald-400/90 shadow-[0_0_24px_rgba(16,185,129,0.3)]'
    : detection.detected
    ? 'border-amber-400/80'
    : 'border-white/25';

  const cornerClass = awaitingNewItem || isLocking || isAligned
    ? 'border-emerald-400'
    : detection.detected
    ? 'border-amber-400'
    : 'border-brand-400';

  const topLabel = awaitingNewItem
    ? 'Captured • Show next item'
    : detection.detected
    ? isAligned
      ? autoAlignEnabled
        ? 'Item detected • Auto-aligned'
        : 'Item detected • Ready'
      : detection.guidanceText
    : 'Show item or document inside border';

  const bottomLabel = awaitingNewItem
    ? 'Move item to scan another'
    : !autoCaptureEnabled
    ? isAligned && autoAlignEnabled
      ? 'Aligned • Tap shutter'
      : 'Manual capture mode'
    : isLocking && pct > 5
    ? `Auto-capturing ${pct}%`
    : detection.detected && !isAligned
    ? detection.guidanceText
    : 'Hold steady';

  const dotClass = awaitingNewItem
    ? 'bg-emerald-400'
    : isLocking || isAligned
    ? 'bg-emerald-400 animate-pulse'
    : detection.detected
    ? 'bg-amber-400'
    : 'bg-brand-400';

  return (
    <>
      {shutterFlash && (
        <div
          data-testid="camera-shutter-flash"
          className="absolute inset-0 bg-white/90 z-40 pointer-events-none transition-opacity duration-200"
        />
      )}

      {/* Live Computer-Vision Quadrilateral Overlay (matches container 1:1) */}
      {pixelPts && detection.detected && (
        <svg
          className="absolute inset-0 w-full h-full pointer-events-none z-10"
          viewBox={`0 0 ${vw} ${vh}`}
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
        >
          <path d={`${outerPath} ${innerPath}`} fill="rgba(2, 6, 23, 0.32)" fillRule="evenodd" />
          <polygon
            points={polygonStr}
            fill={isAligned ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.08)'}
            stroke={strokeColor}
            strokeWidth={Math.max(4, Math.round(vw * 0.004))}
            strokeLinejoin="round"
            strokeDasharray={isAligned ? undefined : `${Math.round(vw * 0.012)} ${Math.round(vw * 0.008)}`}
          />
          {pixelPts.map((pt, idx) => (
            <g key={idx}>
              <circle
                cx={pt.x}
                cy={pt.y}
                r={Math.max(7, Math.round(vw * 0.01))}
                fill={strokeColor}
                fillOpacity={0.28}
              />
              <circle
                cx={pt.x}
                cy={pt.y}
                r={Math.max(3.5, Math.round(vw * 0.005))}
                fill="#ffffff"
                stroke={strokeColor}
                strokeWidth={Math.max(2, Math.round(vw * 0.0022))}
              />
            </g>
          ))}
        </svg>
      )}

      {/* Centered Corner-Bracket Alignment Guide & Dynamic Status HUD */}
      <div
        className={`absolute inset-3 sm:inset-5 border border-dashed ${borderClass} rounded-xl pointer-events-none flex flex-col justify-between p-2.5 sm:p-3 transition-colors duration-200 z-20`}
      >
        {/* Crisp L-shaped Corner Alignment Brackets */}
        <span className={`pointer-events-none absolute -top-0.5 -left-0.5 w-5 h-5 border-t-[3px] border-l-[3px] rounded-tl-lg ${cornerClass}`} />
        <span className={`pointer-events-none absolute -top-0.5 -right-0.5 w-5 h-5 border-t-[3px] border-r-[3px] rounded-tr-lg ${cornerClass}`} />
        <span className={`pointer-events-none absolute -bottom-0.5 -left-0.5 w-5 h-5 border-b-[3px] border-l-[3px] rounded-bl-lg ${cornerClass}`} />
        <span className={`pointer-events-none absolute -bottom-0.5 -right-0.5 w-5 h-5 border-b-[3px] border-r-[3px] rounded-br-lg ${cornerClass}`} />
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span
            data-testid="scanner-top-guidance"
            className="text-[10px] text-white font-mono uppercase bg-slate-900/80 border border-white/15 px-2.5 py-1 rounded-md backdrop-blur-xs inline-flex items-center gap-1.5 shadow-sm"
          >
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`} />
            <span>{topLabel}</span>
          </span>

          {awaitingNewItem && onResetCaptureLock && (
            <button
              type="button"
              onClick={onResetCaptureLock}
              className="pointer-events-auto text-[10px] font-mono uppercase bg-emerald-600/90 hover:bg-emerald-500 text-white px-2.5 py-1 rounded-md shadow-sm cursor-pointer transition-colors"
            >
              Scan Again
            </button>
          )}
        </div>

        <div className="flex flex-col items-end gap-1.5 self-end">
          {autoCaptureEnabled && isLocking && pct > 0 && (
            <div className="w-32 sm:w-40 h-1.5 bg-slate-900/80 rounded-full overflow-hidden border border-white/15">
              <div
                className="h-full bg-emerald-400 transition-all duration-100"
                style={{ width: `${pct}%` }}
              />
            </div>
          )}
          <span
            data-testid="scanner-bottom-guidance"
            className={`text-[10px] font-mono uppercase bg-slate-900/80 border px-2.5 py-1 rounded-md backdrop-blur-xs shadow-sm ${
              isLocking && pct > 5
                ? 'text-emerald-300 border-emerald-400/50'
                : detection.detected && !isAligned
                ? 'text-amber-300 border-amber-400/40'
                : 'text-blue-200 border-white/15'
            }`}
          >
            {bottomLabel}
          </span>
        </div>
      </div>
    </>
  );
};

export default CameraScannerOverlay;
