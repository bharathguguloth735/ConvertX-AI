import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Files, Download, Trash2 } from 'lucide-react';
import apiClient from '@/api/client';
import { FileRecord } from '@/types';
import toast from 'react-hot-toast';
import { formatDistanceToNow } from 'date-fns';
import { getDownloadUrlWithToken } from '@/utils/downloadHelper';
import { FileTypeIcon, StatusBadge, formatSize } from './DashboardCommon';

export const MyFilesPage: React.FC = () => {
  const [page, setPage] = useState(1);
  const [category, setCategory] = useState('');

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
    if (!confirm('Delete this file?')) return;
    try {
      await apiClient.delete(`/files/${id}`);
      toast.success('File deleted');
      refetch();
    } catch {
      toast.error('Failed to delete file');
    }
  };

  return (
    <div className="space-y-5 animate-fade-in max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">My Files</h1>
        <div className="flex items-center gap-2">
          <select
            className="select text-sm py-2 pr-8 w-40 bg-white border-slate-200 text-slate-900 shadow-xs"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            id="file-category-filter"
          >
            <option value="">All Categories</option>
            <option value="pdf">PDF</option>
            <option value="image">Images</option>
            <option value="audio">Audio</option>
            <option value="video">Video</option>
            <option value="ai">AI</option>
          </select>
        </div>
      </div>

      <div className="bg-white rounded-2xl overflow-hidden border border-slate-200 shadow-xs">
        {isLoading ? (
          <div className="overflow-x-auto">
            <table className="data-table text-xs w-full">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600 font-bold">
                  <th>Filename</th>
                  <th className="hidden md:table-cell">Type</th>
                  <th className="hidden sm:table-cell">Size</th>
                  <th>Status</th>
                  <th className="hidden sm:table-cell">Date</th>
                  <th>Actions</th>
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
              <table className="data-table text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-600 font-bold">
                    <th>Filename</th>
                    <th className="hidden md:table-cell">Type</th>
                    <th className="hidden sm:table-cell">Size</th>
                    <th>Status</th>
                    <th className="hidden sm:table-cell">Date</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.items.map((file: FileRecord) => (
                    <tr key={file.id} className="hover:bg-slate-50/80 transition-colors">
                      <td>
                        <div className="flex items-center gap-2">
                          <FileTypeIcon mime={file.mime_type} />
                          <div>
                            <p className="text-slate-900 text-xs font-semibold truncate max-w-[180px]">
                              {file.filename}
                            </p>
                            {file.is_output && <span className="text-brand-600 font-bold text-[10px]">Output</span>}
                          </div>
                        </div>
                      </td>
                      <td className="hidden md:table-cell">
                        <span className="text-xs text-slate-600 font-mono font-medium">
                          {file.mime_type.split('/')[1]?.toUpperCase()}
                        </span>
                      </td>
                      <td className="hidden sm:table-cell">
                        <span className="text-xs text-slate-600 font-medium">{formatSize(file.size)}</span>
                      </td>
                      <td>
                        <StatusBadge status={file.status} />
                      </td>
                      <td className="hidden sm:table-cell">
                        <span className="text-xs text-slate-500 font-medium">
                          {formatDistanceToNow(new Date(file.created_at), { addSuffix: true })}
                        </span>
                      </td>
                      <td>
                        <div className="flex items-center gap-1">
                          {file.download_url && (
                            <a
                              href={getDownloadUrlWithToken(file.download_url, file.filename)}
                              download={file.filename}
                              className="p-1.5 text-slate-500 hover:text-brand-600 transition-colors rounded-lg hover:bg-slate-100"
                              id={`dl-${file.id}`}
                              title={`Download ${file.filename}`}
                            >
                              <Download className="w-3.5 h-3.5" />
                            </a>
                          )}
                          <button
                            onClick={() => deleteFile(file.id)}
                            className="p-1.5 text-slate-400 hover:text-red-600 transition-colors rounded-lg hover:bg-red-50"
                            id={`del-${file.id}`}
                            title="Delete file"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-sm text-slate-600 font-medium">
              <span>{data.total} total files</span>
              <div className="flex gap-2 items-center">
                <button
                  disabled={page === 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="btn-secondary text-xs py-1.5 px-3 disabled:opacity-30"
                >
                  ← Prev
                </button>
                <span className="py-1 px-2 text-slate-900 font-bold text-xs">Page {page}</span>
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
          <div className="py-16 text-center text-slate-500">
            <Files className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p className="font-medium text-slate-600">No files found</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default MyFilesPage;
