import React from 'react';
import { Film, Play, Eye } from 'lucide-react';
import { SocialMediaMetadata } from '@/types';

interface SocialMediaPreviewCardProps {
  metadata: SocialMediaMetadata;
  isPlayingVideo: boolean;
  setIsPlayingVideo: (playing: boolean) => void;
  imageError: boolean;
  setImageError: (error: boolean) => void;
}

export const SocialMediaPreviewCard: React.FC<SocialMediaPreviewCardProps> = ({
  metadata,
  isPlayingVideo,
  setIsPlayingVideo,
  imageError,
  setImageError,
}) => {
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

  return (
    <div className="w-full md:w-80 flex-shrink-0">
      <div className="relative rounded-2xl overflow-hidden bg-slate-100 border border-slate-200 aspect-[9/14] sm:aspect-square md:aspect-[9/13] flex items-center justify-center shadow-md group">
        {isPlayingVideo && metadata.video_preview_url ? (
          <video
            controls
            autoPlay
            playsInline
            src={metadata.video_preview_url}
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

            {metadata.video_preview_url && (
              <button
                type="button"
                onClick={() => setIsPlayingVideo(true)}
                className="absolute inset-0 flex items-center justify-center bg-black/30 hover:bg-black/15 transition-all group-hover:scale-105"
              >
                <div className="w-14 h-14 rounded-full bg-white text-slate-900 flex items-center justify-center shadow-xl shadow-purple-900/20">
                  <Play className="w-6 h-6 fill-slate-900 ml-1" />
                </div>
              </button>
            )}
          </>
        )}

        {/* Top Badges */}
        <div className="absolute top-3 left-3 flex items-center gap-1.5 pointer-events-none">
          <span className="px-2.5 py-1 rounded-lg bg-pink-600 text-white text-[10px] font-extrabold uppercase tracking-wider shadow-md">
            {metadata.media_type === 'reel' ? '🎬 REEL' : metadata.media_type.toUpperCase()}
          </span>
          {metadata.duration && (
            <span className="px-2 py-1 rounded-lg bg-black/75 text-white text-[10px] font-mono backdrop-blur-md">
              {formatDuration(metadata.duration)}
            </span>
          )}
        </div>

        {/* Watch Preview Toggle Button */}
        {metadata.video_preview_url && (
          <button
            type="button"
            onClick={() => setIsPlayingVideo(!isPlayingVideo)}
            className="absolute bottom-3 right-3 px-2.5 py-1 rounded-lg bg-black/80 hover:bg-black text-white text-[11px] font-medium backdrop-blur-md flex items-center gap-1 border border-white/15 shadow-sm"
          >
            <Eye className="w-3.5 h-3.5" />
            {isPlayingVideo ? 'Show Poster' : 'Watch Preview'}
          </button>
        )}
      </div>
    </div>
  );
};
