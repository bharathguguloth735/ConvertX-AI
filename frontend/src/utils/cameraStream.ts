/**
 * Shared registry & cleanup helpers for browser camera MediaStream instances.
 * Prevents orphaned tracks from keeping the browser camera indicator lit after
 * closing the camera, capturing a page, switching routes, or StrictMode remounts.
 */

const activeStreams = new Set<MediaStream>();

export function registerCameraStream(stream: MediaStream | null | undefined): void {
  if (!stream) return;
  activeStreams.add(stream);
}

export function releaseStreamTracks(
  stream: MediaStream | null | undefined,
  videoEl?: HTMLVideoElement | null
): void {
  const streamsToStop = new Set<MediaStream>();
  if (stream) {
    streamsToStop.add(stream);
  }
  if (videoEl && videoEl.srcObject && typeof (videoEl.srcObject as MediaStream).getTracks === 'function') {
    streamsToStop.add(videoEl.srcObject as MediaStream);
  }

  for (const s of streamsToStop) {
    try {
      s.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore individual track stop errors
        }
      });
    } catch {
      // ignore stream iteration errors
    }
    activeStreams.delete(s);
  }

  if (videoEl) {
    try {
      videoEl.pause();
    } catch {
      // ignore jsdom / unattached pause errors
    }
    videoEl.srcObject = null;
  }
}

export function stopAllActiveCameraStreams(videoEl?: HTMLVideoElement | null): void {
  const snapshot = Array.from(activeStreams);
  for (const stream of snapshot) {
    releaseStreamTracks(stream, null);
  }
  releaseStreamTracks(null, videoEl);
}
