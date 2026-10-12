import React from 'react';
import { FileText, Image, Music, Video } from 'lucide-react';

export const FileTypeIcon: React.FC<{ mime: string }> = ({ mime }) => {
  const icons: Record<string, { icon: React.ReactElement; bg: string }> = {
    'application/pdf': { icon: <FileText className="w-3.5 h-3.5" />, bg: 'bg-red-500/20 text-red-400' },
    'image/': { icon: <Image className="w-3.5 h-3.5" />, bg: 'bg-violet-500/20 text-violet-400' },
    'audio/': { icon: <Music className="w-3.5 h-3.5" />, bg: 'bg-emerald-500/20 text-emerald-400' },
    'video/': { icon: <Video className="w-3.5 h-3.5" />, bg: 'bg-blue-500/20 text-blue-400' },
  };
  const match = Object.entries(icons).find(([k]) => mime.startsWith(k));
  const { icon, bg } = match?.[1] ?? {
    icon: <FileText className="w-3.5 h-3.5" />,
    bg: 'bg-slate-500/20 text-slate-400',
  };
  return <div className={`w-6 h-6 rounded flex items-center justify-center flex-shrink-0 ${bg}`}>{icon}</div>;
};

export const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const map: Record<string, string> = {
    completed: 'badge-success',
    failed: 'badge-error',
    processing: 'badge-warn',
    uploaded: 'badge-info',
    pending: 'badge-pending',
  };
  return <span className={`badge text-xs ${map[status] || 'badge-pending'}`}>{status}</span>;
};

export const formatSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
};
