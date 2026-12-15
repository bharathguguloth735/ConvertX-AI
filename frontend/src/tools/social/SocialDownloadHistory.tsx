import React from 'react';
import { Clock, Download } from 'lucide-react';
import { SocialMediaDownloadRecord } from '@/types';
import { getDownloadUrlWithToken, sanitizeDownloadFilename } from '@/utils/downloadHelper';

interface SocialDownloadHistoryProps {
  history: SocialMediaDownloadRecord[];
  isSubscriptionLocked?: boolean;
  onLockedDownload?: () => void;
}

export const SocialDownloadHistory: React.FC<SocialDownloadHistoryProps> = ({
  history,
  isSubscriptionLocked = false,
  onLockedDownload,
}) => {
  if (!history || history.length === 0) return null;

  const formatBytes = (bytes?: number) => {
    if (!bytes) return 'N/A';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const renderAction = (h: SocialMediaDownloadRecord, compact = false) => {
    if (!h.download_url) {
      return <span className="text-slate-400 text-xs shrink-0">Expired</span>;
    }
    const baseBtnClass = compact ? 'px-2.5 py-1.5 shrink-0' : 'px-3 py-1';
    if (isSubscriptionLocked && onLockedDownload) {
      return (
        <button
          type="button"
          onClick={onLockedDownload}
          className={`${baseBtnClass} rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-semibold text-xs inline-flex items-center gap-1 transition-colors cursor-pointer`}
        >
          <Download className="w-3.5 h-3.5" /> Unlock
        </button>
      );
    }
    const linkColors = compact
      ? 'bg-white border border-slate-200 text-brand-700 hover:text-brand-800'
      : 'bg-slate-100 hover:bg-slate-200 text-brand-700 hover:text-brand-800';
    return (
      <a
        href={getDownloadUrlWithToken(h.download_url, h.filename || h.title || 'media')}
        download={sanitizeDownloadFilename(h.filename || h.title || 'media')}
        className={`${baseBtnClass} rounded-lg ${linkColors} font-semibold text-xs inline-flex items-center gap-1 transition-colors`}
      >
        <Download className="w-3.5 h-3.5" /> Download
      </a>
    );
  };

  return (
    <div className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-sm mb-4">
      <h2 className="text-sm sm:text-base font-bold text-slate-900 mb-3 sm:mb-4 flex items-center gap-2">
        <Clock className="w-4 h-4 text-brand-600" /> Recent Downloads
      </h2>

      {/* Mobile stacked history cards */}
      <div className="md:hidden space-y-2.5">
        {history.map((h) => (
          <div
            key={h.id}
            className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex flex-col gap-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="uppercase font-mono text-[11px] text-brand-700 font-bold">
                  {h.platform}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 shrink-0">
                  {h.status}
                </span>
              </div>
              <span className="font-mono text-slate-500 text-[11px] shrink-0">
                {formatBytes(h.file_size)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2.5">
              <p className="text-xs font-medium text-slate-800 truncate min-w-0 flex-1">
                {h.title || h.source_url}
              </p>
              {renderAction(h, true)}
            </div>
          </div>
        ))}
      </div>

      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500 font-mono text-[11px] uppercase">
              <th className="py-2.5 px-3">Platform</th>
              <th className="py-2.5 px-3">Media Title</th>
              <th className="py-2.5 px-3">Status</th>
              <th className="py-2.5 px-3">Size</th>
              <th className="py-2.5 px-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {history.map((h) => (
              <tr key={h.id} className="hover:bg-slate-50 transition-colors">
                <td className="py-3 px-3 uppercase font-mono text-xs text-brand-600 font-bold">
                  {h.platform}
                </td>
                <td className="py-3 px-3 max-w-xs truncate text-slate-800 font-medium">
                  {h.title || h.source_url}
                </td>
                <td className="py-3 px-3">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">
                    {h.status}
                  </span>
                </td>
                <td className="py-3 px-3 font-mono text-slate-500 text-xs">
                  {formatBytes(h.file_size)}
                </td>
                <td className="py-3 px-3 text-right">
                  {renderAction(h)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
