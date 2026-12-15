import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  ArrowUpDown,
  Filter,
  Clock,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Trash2,
  ArrowRight,
  X,
  Cpu,
  Zap,
  ShieldCheck,
  Archive,
} from 'lucide-react';
import { BatchFileItem } from './types';

interface BatchFileQueueProps {
  items: BatchFileItem[];
  displayItems: BatchFileItem[];
  isProcessing: boolean;
  uploadProgress: number;
  elapsedSeconds: number;
  estimatedSeconds: number;
  searchQuery: string;
  sortBy: 'default' | 'name-asc' | 'name-desc' | 'size-desc' | 'size-asc' | 'status';
  statusFilter: 'all' | 'queued' | 'completed' | 'failed';
  isDragOverQueue: boolean;
  activeOpTitle: string;
  activeOpAccept: string;
  formatBytes: (bytes: number) => string;
  formatTime: (seconds: number) => string;
  getFileExtension: (filename: string) => string;
  onSearchChange: (q: string) => void;
  onSortChange: (s: 'default' | 'name-asc' | 'name-desc' | 'size-desc' | 'size-asc' | 'status') => void;
  onStatusFilterChange: (f: 'all' | 'queued' | 'completed' | 'failed') => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: () => void;
  onDrop: (e: React.DragEvent) => void;
  onRemoveItem: (id: string) => void;
}

export const BatchFileQueue: React.FC<BatchFileQueueProps> = ({
  items,
  displayItems,
  isProcessing,
  uploadProgress,
  elapsedSeconds,
  estimatedSeconds,
  searchQuery,
  sortBy,
  statusFilter,
  isDragOverQueue,
  activeOpTitle,
  activeOpAccept,
  formatBytes,
  formatTime,
  getFileExtension,
  onSearchChange,
  onSortChange,
  onStatusFilterChange,
  onDragOver,
  onDragLeave,
  onDrop,
  onRemoveItem,
}) => {
  /* ── Queue Telemetry & Filter Bar ── */
  const FilterBar = items.length > 0 ? (
    <div className="mb-4 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200/80 text-xs">
        {/* Search */}
        <div className="relative flex-1 min-w-[160px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Filter queue by filename..."
            className="w-full pl-8 pr-7 py-1 rounded-lg bg-white border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* Sort */}
        <div className="flex items-center gap-1.5 shrink-0">
          <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <select
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value as any)}
            className="!w-auto !min-h-[34px] h-[34px] py-1 pl-2.5 pr-8 rounded-lg bg-white border border-slate-200 text-xs text-slate-700 font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500"
          >
            <option value="default">Default Order</option>
            <option value="name-asc">Name (A → Z)</option>
            <option value="name-desc">Name (Z → A)</option>
            <option value="size-desc">Size (Largest)</option>
            <option value="size-asc">Size (Smallest)</option>
            <option value="status">Status</option>
          </select>
        </div>

        {/* Status Filter */}
        <div className="flex items-center gap-1.5 shrink-0">
          <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <select
            value={statusFilter}
            onChange={(e) => onStatusFilterChange(e.target.value as any)}
            className="!w-auto !min-h-[34px] h-[34px] py-1 pl-2.5 pr-8 rounded-lg bg-white border border-slate-200 text-xs text-slate-700 font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500"
          >
            <option value="all">All Status</option>
            <option value="queued">Queued</option>
            <option value="processing">Converting</option>
            <option value="completed">Ready</option>
            <option value="failed">Failed</option>
          </select>
        </div>

        {/* Est. Runtime */}
        <div className="flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-100 font-medium">
          <Clock className="w-3 h-3 text-indigo-500" />
          <span>Est. ~{estimatedSeconds}s</span>
        </div>
      </div>
    </div>
  ) : null;

  /* ── Upload Progress Bar ── */
  const ProgressBar = isProcessing ? (
    <div className="mb-4 bg-slate-50 p-3 rounded-xl border border-slate-200/80">
      <div className="flex justify-between text-xs text-slate-700 mb-1.5 font-semibold">
        <span className="flex items-center space-x-1.5">
          <Cpu className="w-3.5 h-3.5 text-indigo-600 animate-spin" />
          <span>Parallel workers executing batch conversion...</span>
        </span>
        <span>{uploadProgress}% • {formatTime(elapsedSeconds)}</span>
      </div>
      <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden">
        <div
          className="bg-gradient-to-r from-indigo-600 to-violet-600 h-full transition-all duration-300 rounded-full"
          style={{ width: `${uploadProgress}%` }}
        />
      </div>
    </div>
  ) : null;

  /* ── Empty Drop Zone ── */
  const EmptyZone = (
    <div
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={`flex-1 flex flex-col items-center justify-center p-4 sm:p-8 text-center border-2 border-dashed rounded-2xl transition-all duration-200 ${
        isDragOverQueue
          ? 'border-indigo-500 bg-indigo-50/70 scale-[0.99] shadow-inner'
          : 'border-slate-300 hover:border-indigo-400 bg-slate-50/50 hover:bg-slate-50/80'
      }`}
    >
      <div className="relative mb-3.5 sm:mb-4">
        <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-tr from-brand-600 to-brand-500 flex items-center justify-center text-white shadow-lg shadow-brand-500/25">
          <Cpu className="w-7 h-7 sm:w-8 sm:h-8" />
        </div>
        <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-emerald-500 border-2 border-white"></span>
        </span>
      </div>

      <h3 className="text-base font-bold text-slate-900 mb-1">Batch Processing Engine Ready</h3>
      <p className="text-xs text-slate-500 max-w-md mb-4 sm:mb-5 leading-relaxed font-medium">
        Drop your source documents into this workspace to queue them for high-throughput multi-threaded conversion.
      </p>

      <div
        data-testid="batch-target-mode-pill"
        className="inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-1 px-3 py-1.5 rounded-2xl sm:rounded-full bg-indigo-50/80 border border-indigo-200/80 text-[11px] text-indigo-800 font-semibold mb-4 sm:mb-6 max-w-full"
      >
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span className="w-2 h-2 rounded-full bg-indigo-600 shrink-0" />
          <span>Target Mode: <strong>{activeOpTitle}</strong></span>
        </span>
        <span className="hidden sm:inline text-indigo-400" aria-hidden="true">•</span>
        <span className="whitespace-nowrap">Accepts {activeOpAccept.split(',')[0]}</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 w-full max-w-lg text-left">
        <div className="p-3 rounded-xl bg-white border border-slate-200/80 shadow-2xs">
          <div className="flex items-center space-x-2 text-indigo-600 font-bold text-xs mb-1">
            <Zap className="w-3.5 h-3.5" />
            <span>Parallel Workers</span>
          </div>
          <p className="text-[11px] text-slate-500 font-medium leading-tight">Non-blocking multi-threaded pipeline execution.</p>
        </div>
        <div className="p-3 rounded-xl bg-white border border-slate-200/80 shadow-2xs">
          <div className="flex items-center space-x-2 text-emerald-600 font-bold text-xs mb-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Confidential RAM</span>
          </div>
          <p className="text-[11px] text-slate-500 font-medium leading-tight">Volatile sandbox memory. Zero cloud retention.</p>
        </div>
        <div className="p-3 rounded-xl bg-white border border-slate-200/80 shadow-2xs">
          <div className="flex items-center space-x-2 text-violet-600 font-bold text-xs mb-1">
            <Archive className="w-3.5 h-3.5" />
            <span>Unified ZIP Bundle</span>
          </div>
          <p className="text-[11px] text-slate-500 font-medium leading-tight">Organized archive packaged with audit manifest.</p>
        </div>
      </div>
    </div>
  );

  /* ── File Item List ── */
  const ItemList = (
    <div className="flex-1 space-y-2 overflow-y-auto max-h-[460px] pr-1 no-scrollbar">
      <AnimatePresence>
        {displayItems.map((item, index) => {
          const ext = getFileExtension(item.name);
          const isExtPdf = ext === 'PDF';
          const isExtDocx = ext === 'DOCX';
          const isExtImg = ['JPG', 'JPEG', 'PNG', 'WEBP'].includes(ext);

          return (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className={`p-3 sm:p-3.5 rounded-xl border flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 transition-all ${
                item.status === 'completed'
                  ? 'bg-emerald-50/80 border-emerald-200'
                  : item.status === 'failed'
                  ? 'bg-red-50/80 border-red-200'
                  : item.status === 'processing'
                  ? 'bg-indigo-50/80 border-indigo-200'
                  : 'bg-white border-slate-200 shadow-2xs'
              }`}
            >
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                <span className="text-xs font-mono font-semibold text-slate-400 w-5">{index + 1}.</span>
                <div className={`px-2 py-1 rounded-md text-[10px] font-black border flex-shrink-0 tracking-wider ${
                  isExtPdf
                    ? 'bg-red-50 text-red-700 border-red-200'
                    : isExtDocx
                    ? 'bg-blue-50 text-blue-700 border-blue-200'
                    : isExtImg
                    ? 'bg-purple-50 text-purple-700 border-purple-200'
                    : 'bg-slate-100 text-slate-700 border-slate-200'
                }`}>
                  {ext}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-800 truncate max-w-xs sm:max-w-md">{item.name}</p>
                  <div className="flex items-center space-x-2 text-[11px] text-slate-500">
                    <span>{formatBytes(item.size)}</span>
                    {item.outputName && (
                      <>
                        <ArrowRight className="w-3 h-3 text-slate-400" />
                        <span className="text-indigo-600 font-semibold">{item.outputName}</span>
                      </>
                    )}
                    {item.outputSize && (
                      <span className="text-slate-400 font-mono">({formatBytes(item.outputSize)})</span>
                    )}
                    {item.error && <span className="text-red-600 font-medium italic">Error: {item.error}</span>}
                  </div>
                </div>
              </div>

              <div className="flex items-center space-x-3 flex-shrink-0">
                {item.status === 'queued' && (
                  <span className="text-[11px] font-semibold text-slate-600 px-2.5 py-0.5 rounded-md bg-slate-100 border border-slate-200">Queued</span>
                )}
                {item.status === 'processing' && (
                  <span className="text-[11px] font-semibold text-indigo-700 px-2.5 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 flex items-center space-x-1">
                    <RefreshCw className="w-3 h-3 animate-spin" />
                    <span>Converting</span>
                  </span>
                )}
                {item.status === 'completed' && (
                  <span className="text-[11px] font-semibold text-emerald-700 px-2.5 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 flex items-center space-x-1">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Ready</span>
                  </span>
                )}
                {item.status === 'failed' && (
                  <span className="text-[11px] font-semibold text-red-700 px-2.5 py-0.5 rounded-md bg-red-50 border border-red-200 flex items-center space-x-1">
                    <AlertCircle className="w-3 h-3" />
                    <span>Failed</span>
                  </span>
                )}

                {!isProcessing && (
                  <button
                    type="button"
                    onClick={() => onRemoveItem(item.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                    title="Remove from batch"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );

  return (
    <>
      {FilterBar}
      {ProgressBar}
      {items.length === 0 ? EmptyZone : ItemList}
    </>
  );
};
