import React, { useEffect, useMemo, useState } from 'react';
import { Film, Play, Eye, AlertCircle, RotateCcw } from 'lucide-react';
import { SocialMediaMetadata } from '@/types';

interface SocialMediaPreviewCardProps {
  metadata: SocialMediaMetadata;
  isPlayingVideo: boolean;
  setIsPlayingVideo: (playing: boolean) => void;
  imageError: boolean;
  setImageError: (error: boolean) => void;
  fallbackVideoUrl?: string | null;
}

const HOTLINK_PROTECTED_HOSTS = [
  'cdninstagram.com',
  'fbcdn.net',
  'tiktokcdn',
  'googlevideo.com',
  'twimg.com',
];

function extractYouTubeId(url?: string | null): string | null {
  if (!url) return null;
  const match = url.match(
    /(?:youtube\.com\/(?:embed\/|shorts\/|watch\?(?:[^#]*&)?v=)|youtube-nocookie\.com\/embed\/|youtu\.be\/)([a-zA-Z0-9_-]{11})/i
  );
  return match ? match[1] : null;
}

function getEmbedPreviewUrl(videoPreviewUrl?: string | null, sourceUrl?: string | null): string | null {
  const ytId = extractYouTubeId(videoPreviewUrl) || extractYouTubeId(sourceUrl);
  if (ytId) {
    return `https://www.youtube.com/embed/${ytId}?autoplay=1&rel=0`;
  }
  if (videoPreviewUrl && /player\.vimeo\.com\/video\/\d+/i.test(videoPreviewUrl)) {
    const sep = videoPreviewUrl.includes('?') ? '&' : '?';
    return videoPreviewUrl.includes('autoplay=') ? videoPreviewUrl : `${videoPreviewUrl}${sep}autoplay=1`;
  }
  return null;
}

function shouldProxyDirectly(url: string): boolean {
  const lowered = url.toLowerCase();
  return HOTLINK_PROTECTED_HOSTS.some((host) => lowered.includes(host));
}

export const SocialMediaPreviewCard: React.FC<SocialMediaPreviewCardProps> = ({
  metadata,
  isPlayingVideo,
  setIsPlayingVideo,
  imageError,
  setImageError,
  fallbackVideoUrl,
}) => {
  const [useProxyVideo, setUseProxyVideo] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);

  const embedUrl = useMemo(
    () => getEmbedPreviewUrl(metadata.video_preview_url, metadata.source_url),
    [metadata.video_preview_url, metadata.source_url]
  );

  const rawVideoUrl = metadata.video_preview_url || fallbackVideoUrl || null;
  const hasPlayableVideo = Boolean(embedUrl || rawVideoUrl);

  useEffect(() => {
    setUseProxyVideo(Boolean(rawVideoUrl && !embedUrl && shouldProxyDirectly(rawVideoUrl)));
    setVideoFailed(false);
  }, [metadata.id, rawVideoUrl, embedUrl]);

  const formatDuration = (seconds?: number) => {
    if (!seconds) return null;
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const getThumbnailSrc = () => {
    if (!metadata.thumbnail_url) return null;
    if (imageError) {
      return `/api/social/proxy-preview?url=${encodeURIComponent(metadata.thumbnail_url)}`;
    }
    return metadata.thumbnail_url;
  };

  const getVideoSrc = () => {
    if (!rawVideoUrl) return null;
    if (useProxyVideo && (rawVideoUrl.startsWith('http://') || rawVideoUrl.startsWith('https://'))) {
      return `/api/social/proxy-preview?url=${encodeURIComponent(rawVideoUrl)}`;
    }
    return rawVideoUrl;
  };

  const handleVideoError = () => {
    if (
      rawVideoUrl &&
      !useProxyVideo &&
      (rawVideoUrl.startsWith('http://') || rawVideoUrl.startsWith('https://'))
    ) {
      setUseProxyVideo(true);
      return;
    }
    setVideoFailed(true);
  };

  const activeVideoSrc = getVideoSrc();

  const isPortraitReel = metadata.media_type === 'reel';

  return (
    <div
      className={`w-full mx-auto lg:mx-0 lg:max-w-none shrink-0 ${
        isPortraitReel ? 'max-w-[290px] sm:max-w-md lg:w-[290px] xl:w-[310px]' : 'max-w-md lg:w-[350px] xl:w-[390px]'
      }`}
    >
      <div
        className={`relative rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shadow-md group ${
          isPortraitReel ? 'aspect-[4/5] lg:aspect-[9/12]' : 'aspect-video'
        }`}
      >
        {isPlayingVideo && embedUrl ? (
          <iframe
            src={embedUrl}
            title={metadata.title || 'Video Preview'}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            className="w-full h-full border-0 bg-black"
          />
        ) : isPlayingVideo && activeVideoSrc && !videoFailed ? (
          <video
            key={activeVideoSrc}
            controls
            autoPlay
            playsInline
            preload="metadata"
            poster={getThumbnailSrc() || undefined}
            src={activeVideoSrc}
            onError={handleVideoError}
            className="w-full h-full object-contain bg-black"
          />
        ) : (
          <>
            {getThumbnailSrc() ? (
              <img
                src={getThumbnailSrc()!}
                alt="Media Preview"
                referrerPolicy="no-referrer"
                onError={() => setImageError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="flex flex-col items-center justify-center p-6 text-slate-400">
                <Film className="w-12 h-12 mb-2 text-slate-400" />
                <span className="text-xs font-medium">Public Media Preview</span>
              </div>
            )}

            {isPlayingVideo && videoFailed ? (
              <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-xs flex flex-col items-center justify-center p-5 text-center text-white gap-2.5">
                <AlertCircle className="w-8 h-8 text-amber-400" />
                <p className="text-xs font-semibold leading-relaxed text-slate-200">
                  Live stream preview was blocked by the source host. Use the Download options to save the MP4 file.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setVideoFailed(false);
                    setIsPlayingVideo(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold text-white transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retry Preview</span>
                </button>
              </div>
            ) : (
              hasPlayablePreviewButton()
            )}
          </>
        )}

        {/* Top Badges */}
        <div className="absolute top-3 left-3 flex items-center gap-1.5 pointer-events-none">
          <span className="px-2.5 py-1 rounded-lg bg-brand-600 text-white text-[10px] font-extrabold uppercase tracking-wider shadow-md">
            {metadata.media_type === 'reel' ? '🎬 REEL' : metadata.media_type.toUpperCase()}
          </span>
          {metadata.duration && (
            <span className="px-2 py-1 rounded-lg bg-black/75 text-white text-[10px] font-mono backdrop-blur-md">
              {formatDuration(metadata.duration)}
            </span>
          )}
        </div>

        {/* Watch Preview Toggle Button */}
        {hasPlayableVideo && (
          <button
            type="button"
            onClick={() => {
              setVideoFailed(false);
              setIsPlayingVideo(!isPlayingVideo);
            }}
            className={`absolute right-3 px-2.5 py-1 rounded-lg bg-black/80 hover:bg-black text-white text-[11px] font-medium backdrop-blur-md flex items-center gap-1 border border-white/15 shadow-sm cursor-pointer ${isPlayingVideo ? 'top-3' : 'bottom-3'
              }`}
          >
            <Eye className="w-3.5 h-3.5" />
            {isPlayingVideo ? 'Show Poster' : 'Watch Preview'}
          </button>
        )}
      </div>
    </div>
  );

  function hasPlayablePreviewButton() {
    if (!hasPlayableVideo) return null;
    return (
      <button
        type="button"
        aria-label="Play video preview"
        onClick={() => {
          setVideoFailed(false);
          setIsPlayingVideo(true);
        }}
        className="absolute inset-0 flex items-center justify-center bg-black/30 hover:bg-black/15 transition-all group-hover:scale-105 cursor-pointer"
      >
        <div className="w-14 h-14 rounded-full bg-white text-slate-900 flex items-center justify-center shadow-xl shadow-slate-900/20">
          <Play className="w-6 h-6 fill-slate-900 ml-1" />
        </div>
      </button>
    );
  }
};
