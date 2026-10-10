// DocuFlow AI — Mobile Files Screen
import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import {
  Search, MoreVertical, FileText, Image, Music, Video,
  File, Download, Trash2, Share2, Eye, X
} from 'lucide-react';
import { MobileLayout } from '../components/MobileLayout';
import apiClient from '@/api/client';
import { FileRecord } from '@/types';
import { formatDistanceToNow } from 'date-fns';
import { getDownloadUrlWithToken } from '@/utils/downloadHelper';

const filterChips = [
  { id: 'all', label: 'All' },
  { id: 'pdf', label: 'PDF' },
  { id: 'image', label: 'Images' },
  { id: 'document', label: 'Docs' },
  { id: 'audio', label: 'Audio' },
  { id: 'video', label: 'Video' },
];

const getFileIcon = (mime: string, filename: string) => {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  if (mime.includes('pdf') || ext === 'pdf') return { icon: <FileText className="w-5 h-5" />, color: '#ef4444', bg: '#fef2f2', ext: 'PDF' };
  if (mime.includes('word') || ext === 'docx' || ext === 'doc') return { icon: <FileText className="w-5 h-5" />, color: '#3b82f6', bg: '#eff6ff', ext: 'DOCX' };
  if (mime.includes('spreadsheet') || mime.includes('excel') || ext === 'xlsx' || ext === 'xls') return { icon: <FileText className="w-5 h-5" />, color: '#22c55e', bg: '#f0fdf4', ext: 'XLSX' };
  if (mime.includes('image') || ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(ext)) return { icon: <Image className="w-5 h-5" />, color: '#a855f7', bg: '#faf5ff', ext: ext.toUpperCase() };
  if (mime.includes('audio') || ['mp3', 'wav', 'ogg', 'aac', 'flac'].includes(ext)) return { icon: <Music className="w-5 h-5" />, color: '#f59e0b', bg: '#fffbeb', ext: ext.toUpperCase() };
  if (mime.includes('video') || ['mp4', 'mov', 'avi', 'mkv', 'webm'].includes(ext)) return { icon: <Video className="w-5 h-5" />, color: '#ec4899', bg: '#fdf2f8', ext: ext.toUpperCase() };
  return { icon: <File className="w-5 h-5" />, color: '#64748b', bg: '#f1f5f9', ext: ext.toUpperCase() || 'FILE' };
};

const formatSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const MobileFilesPage: React.FC = () => {
  const [activeFilter, setActiveFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const [actionMenu, setActionMenu] = useState<string | null>(null);

  const { data: apiFiles, isLoading, error } = useQuery({
    queryKey: ['mobile-files'],
    queryFn: async () => {
      const { data } = await apiClient.get('/files', { params: { page: 1, per_page: 50 } });
      return Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : [];
    },
    retry: 1,
  });

  const files: FileRecord[] = Array.isArray(apiFiles) ? apiFiles : [];

  const filteredFiles = useMemo(() => {
    let result = files;
    if (activeFilter !== 'all') {
      result = result.filter(f => {
        const cat = activeFilter.toLowerCase();
        if (cat === 'pdf') return f.mime_type.includes('pdf');
        if (cat === 'image') return f.mime_type.includes('image');
        if (cat === 'document') return f.mime_type.includes('word') || f.mime_type.includes('spreadsheet') || f.mime_type.includes('text') || f.mime_type.includes('presentation');
        if (cat === 'audio') return f.mime_type.includes('audio');
        if (cat === 'video') return f.mime_type.includes('video');
        return true;
      });
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(f => f.filename.toLowerCase().includes(q));
    }
    return result;
  }, [files, activeFilter, searchQuery]);

  const handleDownload = (file: FileRecord) => {
    if (file.download_url) {
      window.open(getDownloadUrlWithToken(file.download_url), '_blank');
    }
  };

  return (
    <MobileLayout
      title="My Files"
      showBack={false}
      rightAction={
        <div className="flex items-center gap-1">
          <button className="mobile-header-btn" onClick={() => setShowSearch(!showSearch)} aria-label="Search">
            <Search className="w-5 h-5" />
          </button>
          <button className="mobile-header-btn" aria-label="More">
            <MoreVertical className="w-5 h-5" />
          </button>
        </div>
      }
    >
      <div className="mobile-files-page">
        {/* Search expand */}
        <AnimatePresence>
          {showSearch && (
            <motion.div
              className="mobile-files-search"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
            >
              <div className="mobile-files-search-inner">
                <Search className="w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search files..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  autoFocus
                />
                {searchQuery && (
                  <button onClick={() => setSearchQuery('')}>
                    <X className="w-4 h-4 text-slate-400" />
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Filter Chips */}
        <div className="mobile-filter-chips">
          {filterChips.map(chip => (
            <button
              key={chip.id}
              className={`mobile-filter-chip ${activeFilter === chip.id ? 'active' : ''}`}
              onClick={() => setActiveFilter(chip.id)}
            >
              {chip.label}
            </button>
          ))}
        </div>

        {/* File List */}
        <div className="mobile-file-list">
          {isLoading ? (
            <div className="mobile-files-empty">
              <File className="w-12 h-12 text-slate-300" />
              <p>Loading your files...</p>
            </div>
          ) : error ? (
            <div className="mobile-files-empty">
              <File className="w-12 h-12 text-slate-300" />
              <p>Unable to load your files</p>
              <span className="text-xs text-slate-500">Please try again in a moment.</span>
            </div>
          ) : filteredFiles.length === 0 ? (
            <div className="mobile-files-empty">
              <File className="w-12 h-12 text-slate-300" />
              <p>No files yet</p>
              <span className="text-xs text-slate-500">Upload your first file to get started.</span>
            </div>
          ) : (
            filteredFiles.map((file, idx) => {
              const info = getFileIcon(file.mime_type, file.filename);
              return (
                <motion.div
                  key={file.id}
                  className="mobile-file-row"
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.25, delay: idx * 0.04 }}
                  whileTap={{ scale: 0.98 }}
                >
                  <div className="mobile-file-icon" style={{ background: info.bg, color: info.color }}>
                    {info.icon}
                    <span className="mobile-file-ext-badge" style={{ background: info.color }}>
                      {info.ext}
                    </span>
                  </div>
                  <div className="mobile-file-info">
                    <p className="mobile-file-name">{file.filename}</p>
                    <p className="mobile-file-meta">
                      {formatSize(file.size)} &bull; {formatDistanceToNow(new Date(file.created_at), { addSuffix: true })}
                    </p>
                  </div>
                  <button
                    className="mobile-file-action-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActionMenu(actionMenu === file.id ? null : file.id);
                    }}
                    aria-label="File actions"
                  >
                    <MoreVertical className="w-5 h-5 text-slate-400" />
                  </button>

                  {/* Action Menu */}
                  <AnimatePresence>
                    {actionMenu === file.id && (
                      <motion.div
                        className="mobile-file-action-menu"
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                      >
                        <button onClick={() => { handleDownload(file); setActionMenu(null); }}>
                          <Download className="w-4 h-4" /> Download
                        </button>
                        <button onClick={() => setActionMenu(null)}>
                          <Share2 className="w-4 h-4" /> Share
                        </button>
                        <button onClick={() => setActionMenu(null)}>
                          <Eye className="w-4 h-4" /> Preview
                        </button>
                        <button className="text-red-500" onClick={() => setActionMenu(null)}>
                          <Trash2 className="w-4 h-4" /> Delete
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              );
            })
          )}
        </div>
      </div>
    </MobileLayout>
  );
};

export default MobileFilesPage;
