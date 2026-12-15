import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Files, Download, ExternalLink, Trash2, X } from 'lucide-react';
import apiClient from '@/api/client';
import { FileRecord } from '@/types';
import toast from 'react-hot-toast';
import { formatDistanceToNow } from 'date-fns';
import { downloadFile, getDownloadUrlWithToken, openFile } from '@/utils/downloadHelper';
import { FILTERABLE_FILE_CATEGORIES, getFileCategoryMeta } from '@/utils/fileCategories';
import { FileTypeIcon, StatusBadge, formatSize } from './DashboardCommon';

const MIME_TYPE_LABELS: Record<string, string> = {
  'application/pdf': 'PDF',
  'application/zip': 'ZIP',
  'application/x-zip-compressed': 'ZIP',
  'application/x-rar-compressed': 'RAR',
  'application/x-7z-compressed': '7Z',
  'application/msword': 'DOC',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'DOCX',
  'application/vnd.ms-excel': 'XLS',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'XLSX',
  'application/vnd.ms-powerpoint': 'PPT',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'PPTX',
  'image/jpeg': 'JPEG',
  'image/png': 'PNG',
  'image/webp': 'WEBP',
  'image/svg+xml': 'SVG',
  'audio/mpeg': 'MP3',
  'video/mp4': 'MP4',
  'text/plain': 'TXT',
  'text/csv': 'CSV',
  'application/json': 'JSON',
};

export function formatCompactFileType(mimeType?: string, filename?: string): string {
  const normalizedMime = (mimeType || '').split(';')[0].trim().toLowerCase();
  if (normalizedMime && MIME_TYPE_LABELS[normalizedMime]) {
    return MIME_TYPE_LABELS[normalizedMime];
  }
  const extMatch = (filename || '').match(/\.([a-z0-9]{1,8})$/i);
  if (extMatch) {
    return extMatch[1].toUpperCase();
  }
  const subtype = (normalizedMime.split('/')[1] || 'FILE')
    .replace(/^x-/, '')
    .replace(/^vnd\.openxmlformats-officedocument\./, '')
    .replace(/^vnd\./, '')
    .split(/[.+]/)[0]
    .toUpperCase();
  return subtype.slice(0, 8) || 'FILE';
}

export const MyFilesPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [page, setPage] = useState(1);
  const category = (searchParams.get('category') || '').trim().toLowerCase();

  const handleCategoryChange = (nextCategory: string) => {
    setPage(1);
    const nextParams = new URLSearchParams(searchParams);
    if (nextCategory) {
      nextParams.set('category', nextCategory);
    } else {
      nextParams.delete('category');
    }
    setSearchParams(nextParams, { replace: true });
  };

  const activeCategoryMeta = category ? getFileCategoryMeta(category) : null;

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['files', page, category],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), per_page: '20' });
      if (category) params.append('category', category);
      const { data } = await apiClient.get(`/files?${params}`);
      return data;
    },
  });

  const deleteFile = async (id: string) => {
    try {
      await apiClient.delete(`/files/${id}`);
      toast.success('File deleted');
      refetch();
    } catch {
      toast.error('Failed to delete file');
    }
  };

  return (
    <div className="space-y-5 animate-fade-in w-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">My Files</h1>
          <p className="text-slate-600 dark:text-slate-400 text-xs sm:text-sm mt-0.5 font-medium">
            {activeCategoryMeta
              ? `Showing stored files in ${activeCategoryMeta.label} (${activeCategoryMeta.description.toLowerCase()}).`
              : 'Download, filter, and manage your processed files.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {category && (
            <button
              type="button"
              onClick={() => handleCategoryChange('')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-brand-50 dark:bg-brand-950/50 border border-brand-200 dark:border-brand-800 text-brand-700 dark:text-brand-300 text-xs font-bold hover:bg-brand-100 dark:hover:bg-brand-900/60 transition-colors cursor-pointer"
            >
              <span>Filter: {activeCategoryMeta?.shortLabel || category}</span>
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <select
            className="select text-sm py-2 pr-8 w-48 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white shadow-xs"
            value={category}
            onChange={(e) => handleCategoryChange(e.target.value)}
            id="file-category-filter"
            aria-label="Filter files by category"
          >
            <option value="">All Categories</option>
            {FILTERABLE_FILE_CATEGORIES.map((cat) => (
              <option key={cat.key} value={cat.key}>
                {cat.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-xs">
        {isLoading ? (
          <div className="overflow-x-auto">
            <table className="data-table w-full text-xs [&_th]:!px-2.5 sm:[&_th]:!px-3 lg:[&_th]:!px-3.5 [&_th]:!py-2.5 sm:[&_th]:!py-3 [&_td]:!px-2.5 sm:[&_td]:!px-3 lg:[&_td]:!px-3.5 [&_td]:!py-2.5 sm:[&_td]:!py-3">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600 font-bold">
                  <th>Filename</th>
                  <th className="hidden md:table-cell">Type</th>
                  <th className="hidden sm:table-cell">Size</th>
                  <th>Status</th>
                  <th className="hidden sm:table-cell">Date</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[...Array(5)].map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 bg-slate-200 rounded-lg"></div>
                        <div className="flex flex-col gap-1">
                          <div className="w-32 h-3 bg-slate-200 rounded"></div>
                          <div className="w-16 h-2 bg-slate-100 rounded"></div>
                        </div>
                      </div>
                    </td>
                    <td className="hidden md:table-cell py-3 px-4">
                      <div className="w-12 h-3 bg-slate-200 rounded"></div>
                    </td>
                    <td className="hidden sm:table-cell py-3 px-4">
                      <div className="w-10 h-3 bg-slate-200 rounded"></div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="w-16 h-5 bg-slate-200 rounded-full"></div>
                    </td>
                    <td className="hidden sm:table-cell py-3 px-4">
                      <div className="w-20 h-3 bg-slate-200 rounded"></div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex gap-1">
                        <div className="w-6 h-6 bg-slate-200 rounded"></div>
                        <div className="w-6 h-6 bg-slate-200 rounded"></div>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : data?.items?.length ? (
          <>
            <div className="overflow-x-auto">
              <table className="data-table w-full text-xs [&_th]:!px-2.5 sm:[&_th]:!px-3 lg:[&_th]:!px-3.5 [&_th]:!py-2.5 sm:[&_th]:!py-3 [&_td]:!px-2.5 sm:[&_td]:!px-3 lg:[&_td]:!px-3.5 [&_td]:!py-2.5 sm:[&_td]:!py-3">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-bold">
                    <th>Filename</th>
                    <th className="hidden md:table-cell">Type</th>
                    <th className="hidden sm:table-cell">Size</th>
                    <th>Status</th>
                    <th className="hidden sm:table-cell">Date</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.items.map((file: FileRecord) => (
                    <tr key={file.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileTypeIcon mime={file.mime_type} />
                          <div className="min-w-0">
                            <p
                              className="text-slate-900 dark:text-white text-xs font-semibold truncate max-w-[135px] sm:max-w-[180px] lg:max-w-[230px] xl:max-w-[280px]"
                              title={file.filename}
                            >
                              {file.filename}
                            </p>
                            {file.is_output && <span className="text-brand-600 dark:text-brand-400 font-bold text-[10px]">Output</span>}
                          </div>
                        </div>
                      </td>
                      <td className="hidden md:table-cell whitespace-nowrap">
                        <span
                          className="text-xs text-slate-600 dark:text-slate-300 font-mono font-semibold whitespace-nowrap"
                          title={file.mime_type}
                        >
                          {formatCompactFileType(file.mime_type, file.filename)}
                        </span>
                      </td>
                      <td className="hidden sm:table-cell whitespace-nowrap">
                        <span className="text-xs text-slate-600 dark:text-slate-300 font-medium tabular-nums whitespace-nowrap">
                          {formatSize(file.size)}
                        </span>
                      </td>
                      <td className="whitespace-nowrap">
                        <StatusBadge status={file.status} />
                      </td>
                      <td className="hidden sm:table-cell whitespace-nowrap">
                        <span className="text-xs text-slate-500 dark:text-slate-400 font-medium whitespace-nowrap">
                          {formatDistanceToNow(new Date(file.created_at), { addSuffix: true })}
                        </span>
                      </td>
                      <td className="whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5 sm:gap-2">
                          {file.download_url && (
                            <>
                              <button
                                type="button"
                                onClick={() => openFile(file.download_url!, file.filename)}
                                className="w-9 h-9 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-brand-600 bg-slate-50 dark:bg-slate-800 hover:bg-brand-50 dark:hover:bg-brand-950/50 rounded-xl border border-slate-200/90 dark:border-slate-700 hover:border-brand-300 transition-all shadow-2xs hover:shadow-xs active:scale-95 cursor-pointer"
                                id={`open-${file.id}`}
                                title={`Open ${file.filename}`}
                              >
                                <ExternalLink className="w-4 h-4" />
                              </button>
                              <a
                                href={getDownloadUrlWithToken(file.download_url, file.filename)}
                                download={file.filename}
                                onClick={(e) => {
                                  e.preventDefault();
                                  downloadFile(file.download_url!, file.filename);
                                }}
                                className="w-9 h-9 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-brand-600 bg-slate-50 dark:bg-slate-800 hover:bg-brand-50 dark:hover:bg-brand-950/50 rounded-xl border border-slate-200/90 dark:border-slate-700 hover:border-brand-300 transition-all shadow-2xs hover:shadow-xs active:scale-95 cursor-pointer"
                                id={`dl-${file.id}`}
                                title={`Download ${file.filename}`}
                              >
                                <Download className="w-4.5 h-4.5" />
                              </a>
                            </>
                          )}
                          <button
                            onClick={() => deleteFile(file.id)}
                            className="w-9 h-9 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-rose-600 bg-slate-50 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl border border-slate-200/90 dark:border-slate-700 hover:border-rose-300 transition-all shadow-2xs hover:shadow-xs active:scale-95 cursor-pointer"
                            id={`del-${file.id}`}
                            title="Delete file"
                          >
                            <Trash2 className="w-4.5 h-4.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-sm text-slate-600 dark:text-slate-400 font-medium">
              <span>{data.total} total files</span>
              <div className="flex gap-2 items-center">
                <button
                  disabled={page === 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="btn-secondary text-xs py-1.5 px-3 disabled:opacity-30"
                >
                  ← Prev
                </button>
                <span className="py-1 px-2 text-slate-900 dark:text-white font-bold text-xs">Page {page}</span>
                <button
                  disabled={data.items.length < 20}
                  onClick={() => setPage((p) => p + 1)}
                  className="btn-secondary text-xs py-1.5 px-3 disabled:opacity-30"
                >
                  Next →
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="py-16 text-center text-slate-500 dark:text-slate-400 space-y-2.5">
            <Files className="w-10 h-10 mx-auto opacity-30" />
            <p className="font-medium text-slate-600 dark:text-slate-300">
              {activeCategoryMeta
                ? `No files found in ${activeCategoryMeta.label}`
                : 'No files found'}
            </p>
            {category && (
              <button
                type="button"
                onClick={() => handleCategoryChange('')}
                className="btn-secondary text-xs py-1.5 px-3"
              >
                Show All Categories
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default MyFilesPage;
