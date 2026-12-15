import type { ReactNode } from 'react';
import { BarChart3 } from 'lucide-react';

export const formatBytes = (n = 0) =>
  n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;

export function DataCard({ title, rows }: { title: string; rows: (string | number)[][] }) {
  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs">
      <h2 className="font-bold text-slate-900 dark:text-white mb-4 flex gap-2 items-center text-sm sm:text-base">
        <BarChart3 className="w-4 h-4 text-brand-600 dark:text-brand-400" />
        {title}
      </h2>
      {rows.length ? (
        <div className="space-y-2">
          {rows.map(([a, b]) => (
            <div
              className="flex justify-between items-center py-2 px-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100/80 dark:hover:bg-slate-800 transition-colors text-sm"
              key={String(a)}
            >
              <span className="text-slate-700 dark:text-slate-300 font-semibold capitalize text-xs sm:text-sm">{a}</span>
              <span className="font-black text-slate-900 dark:text-white bg-white dark:bg-slate-700/80 border border-slate-200 dark:border-slate-600 px-2.5 py-0.5 rounded-lg text-xs shadow-2xs">
                {b}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-slate-400 dark:text-slate-500 py-6 text-center font-medium">No analytics data available yet</p>
      )}
    </div>
  );
}

export function Table({
  headers,
  children,
  compact = false,
}: {
  headers: (string | ReactNode)[];
  children: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50/90 dark:bg-slate-800/90 border-b border-slate-200/80 dark:border-slate-800">
            <tr>
              {headers.map((h, i) => {
                const isLastAction =
                  typeof h === 'string' &&
                  i === headers.length - 1 &&
                  (h.toLowerCase() === 'actions' || h.toLowerCase() === 'action');
                return (
                  <th
                    key={typeof h === 'string' ? h : i}
                    className={`${compact ? 'px-2 lg:px-2.5 py-2.5' : 'px-4 py-3.5'} text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 whitespace-nowrap ${
                      isLastAction ? 'text-right' : 'text-left'
                    }`}
                  >
                    {h}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {children}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function Loading() {
  return (
    <div className="space-y-4 py-6 w-full animate-pulse">
      <div className="flex gap-4">
        <div className="h-24 bg-slate-200 dark:bg-slate-800 rounded-2xl w-1/4 shadow-sm border border-slate-100 dark:border-slate-700"></div>
        <div className="h-24 bg-slate-200 dark:bg-slate-800 rounded-2xl w-1/4 shadow-sm border border-slate-100 dark:border-slate-700"></div>
        <div className="h-24 bg-slate-200 dark:bg-slate-800 rounded-2xl w-1/4 shadow-sm border border-slate-100 dark:border-slate-700"></div>
        <div className="h-24 bg-slate-200 dark:bg-slate-800 rounded-2xl w-1/4 shadow-sm border border-slate-100 dark:border-slate-700"></div>
      </div>
      <div className="h-[400px] bg-slate-200 dark:bg-slate-800 rounded-2xl w-full shadow-sm border border-slate-100 dark:border-slate-700 mt-4"></div>
    </div>
  );
}
