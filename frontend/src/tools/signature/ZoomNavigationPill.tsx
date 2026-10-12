import React from 'react';
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from 'lucide-react';
import { ActiveToolMode } from './types';

export interface ZoomNavigationPillProps {
  currentPage: number;
  totalPages: number;
  setCurrentPage: (updater: (prev: number) => number) => void;
  activeTool: ActiveToolMode;
  zoom: number;
  setZoom: (updater: (prev: number) => number) => void;
}

export const ZoomNavigationPill: React.FC<ZoomNavigationPillProps> = ({
  currentPage,
  totalPages,
  setCurrentPage,
  activeTool,
  zoom,
  setZoom,
}) => {
  return (
    <div className="flex items-center justify-between w-full max-w-[620px] mb-3 bg-white border border-slate-200/90 rounded-2xl px-4 py-2 shadow-sm text-xs font-semibold text-slate-700">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={currentPage <= 1}
          onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
          className="p-1 rounded-lg hover:bg-slate-100 disabled:opacity-30 transition cursor-pointer"
          title="Previous Page"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="font-bold text-slate-900 px-1">
          Page {currentPage} of {totalPages}
        </span>
        <button
          type="button"
          disabled={currentPage >= totalPages}
          onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
          className="p-1 rounded-lg hover:bg-slate-100 disabled:opacity-30 transition cursor-pointer"
          title="Next Page"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      <div className="text-[11px] font-bold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200">
        {activeTool === 'edit_text'
          ? '💡 Click any word on the document to edit letters/text'
          : `Click to place ${activeTool}`}
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.1).toFixed(1))))}
          className="p-1 rounded-lg hover:bg-slate-100 transition cursor-pointer"
          title="Zoom Out"
        >
          <ZoomOut className="w-4 h-4 text-slate-600" />
        </button>
        <span className="font-mono text-slate-800 w-11 text-center font-bold">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.1).toFixed(1))))}
          className="p-1 rounded-lg hover:bg-slate-100 transition cursor-pointer"
          title="Zoom In"
        >
          <ZoomIn className="w-4 h-4 text-slate-600" />
        </button>
        <button
          type="button"
          onClick={() => setZoom(() => 1.0)}
          className="text-[10px] font-bold text-slate-500 hover:text-slate-800 px-1.5 py-0.5 rounded bg-slate-100 cursor-pointer"
        >
          100%
        </button>
      </div>
    </div>
  );
};

export default ZoomNavigationPill;
