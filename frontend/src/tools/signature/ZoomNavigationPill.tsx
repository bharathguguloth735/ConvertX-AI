import React from 'react';
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from 'lucide-react';
import { ActiveToolMode } from './types';

export interface ZoomNavigationPillProps {
  currentPage: number;
  totalPages: number;
  setCurrentPage: (updater: (prev: number) => number) => void;
  activeTool: ActiveToolMode;
  granularity?: 'word' | 'line';
  zoom: number;
  setZoom: (updater: (prev: number) => number) => void;
  onFitZoom?: () => void;
}

const TOOL_TIPS: Record<ActiveToolMode, string> = {
  edit_text: 'Click or tap any word to edit text',
  add_text: 'Click or tap on the PDF to add a text box',
  signature: 'Click or tap on the PDF to place a signature',
  date: 'Click or tap on the PDF to place a date stamp',
  checkbox: 'Click or tap on the PDF to place a checkbox',
  cross: 'Click or tap on the PDF to place a cross mark',
  whiteout: 'Click or tap on the PDF to place a whiteout block',
  highlight: 'Click or tap on the PDF to highlight an area',
};

export const ZoomNavigationPill: React.FC<ZoomNavigationPillProps> = ({
  currentPage,
  totalPages,
  setCurrentPage,
  activeTool,
  granularity = 'word',
  zoom,
  setZoom,
  onFitZoom,
}) => {
  const tipText =
    activeTool === 'edit_text' && granularity === 'line'
      ? 'Click or tap any line to edit text'
      : TOOL_TIPS[activeTool] || 'Select a tool to edit';

  return (
    <div className="w-full max-w-4xl mb-3 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl px-3 sm:px-4 py-2 shadow-sm text-xs font-semibold text-slate-700 dark:text-slate-200 flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-1 shrink-0 whitespace-nowrap">
        <button
          type="button"
          disabled={currentPage <= 1}
          onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
          className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 transition cursor-pointer"
          title="Previous Page"
          aria-label="Previous Page"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="font-bold text-slate-900 dark:text-white px-1 whitespace-nowrap">
          Page {currentPage} of {totalPages}
        </span>
        <button
          type="button"
          disabled={currentPage >= totalPages}
          onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
          className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 transition cursor-pointer"
          title="Next Page"
          aria-label="Next Page"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      <div className="order-3 md:order-2 w-full md:w-auto text-center text-[11px] font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 px-2.5 py-1 rounded-lg border border-blue-200 dark:border-blue-800/70">
        {tipText}
      </div>

      <div className="order-2 md:order-3 flex items-center gap-1 sm:gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.1).toFixed(2))))}
          className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          title="Zoom Out"
          aria-label="Zoom Out"
        >
          <ZoomOut className="w-4 h-4 text-slate-600 dark:text-slate-300" />
        </button>
        <span className="font-mono text-slate-800 dark:text-slate-100 min-w-[44px] text-center font-bold tabular-nums">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(2.0, Number((z + 0.1).toFixed(2))))}
          className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          title="Zoom In"
          aria-label="Zoom In"
        >
          <ZoomIn className="w-4 h-4 text-slate-600 dark:text-slate-300" />
        </button>
        <button
          type="button"
          onClick={() => (onFitZoom ? onFitZoom() : setZoom(() => 1.0))}
          className="text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap"
          title={onFitZoom ? 'Fit page to screen width' : 'Reset zoom to 100%'}
        >
          {onFitZoom ? 'Fit' : 'Reset'}
        </button>
      </div>
    </div>
  );
};

export default ZoomNavigationPill;
