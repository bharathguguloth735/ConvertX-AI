import React from 'react';
import { PagePreview } from './types';

export interface ThumbnailStripProps {
  pages: PagePreview[];
  currentPage: number;
  setCurrentPage: (page: number) => void;
}

export const ThumbnailStrip: React.FC<ThumbnailStripProps> = ({
  pages,
  currentPage,
  setCurrentPage,
}) => {
  if (pages.length <= 1) return null;

  return (
    <div className="mt-5 flex items-center gap-2 max-w-full overflow-x-auto p-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs">
      {pages.map((p) => (
        <button
          key={p.page_number}
          type="button"
          onClick={() => setCurrentPage(p.page_number)}
          className={`relative rounded-lg border-2 p-1 transition flex flex-col items-center shrink-0 cursor-pointer ${
            currentPage === p.page_number
              ? 'border-brand-600 bg-brand-50 dark:bg-brand-950/40 shadow-xs'
              : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 bg-slate-50 dark:bg-slate-800'
          }`}
        >
          <div className="w-14 h-20 bg-white overflow-hidden rounded shadow-2xs">
            <img
              src={p.image_data}
              alt={`Page ${p.page_number}`}
              className="w-full h-full object-cover pointer-events-none"
            />
          </div>
          <span className="text-[10px] font-bold text-slate-700 dark:text-slate-200 mt-1">
            Page {p.page_number}
          </span>
        </button>
      ))}
    </div>
  );
};

export default ThumbnailStrip;
