import React from 'react';
import { Clock, Download } from 'lucide-react';
import { SocialMediaDownloadRecord } from '@/types';
import { getDownloadUrlWithToken, sanitizeDownloadFilename } from '@/utils/downloadHelper';

interface SocialDownloadHistoryProps {
  history: SocialMediaDownloadRecord[];
}

export const SocialDownloadHistory: React.FC<SocialDownloadHistoryProps> = ({ history }) => {
  if (!history || history.length === 0) return null;

  const formatBytes = (bytes?: number) => {
    if (!bytes) return 'N/A';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  return (
    <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm mb-10">
      <h2 className="text-base font-bold text-slate-900 mb-4 flex items-center gap-2">
        <Clock className="w-4 h-4 text-purple-600" /> Recent Downloads
      </h2>

      <div className="overflow-x-auto">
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
                <td className="py-3 px-3 uppercase font-mono text-xs text-purple-600 font-bold">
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
                  {h.download_url ? (
                    <a
                      href={getDownloadUrlWithToken(h.download_url, h.filename || h.title || 'media')}
                      download={sanitizeDownloadFilename(h.filename || h.title || 'media')}
                      className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-purple-700 hover:text-purple-900 font-semibold text-xs inline-flex items-center gap-1 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" /> Download
                    </a>
                  ) : (
                    <span className="text-slate-400 text-xs">Expired</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
