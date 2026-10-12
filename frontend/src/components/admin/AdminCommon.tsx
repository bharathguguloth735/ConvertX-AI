import type { ReactNode } from 'react';
import { BarChart3 } from 'lucide-react';

export const formatBytes = (n = 0) =>
  n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;

export function DataCard({ title, rows }: { title: string; rows: (string | number)[][] }) {
  return (
    <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs">
      <h2 className="font-bold text-slate-900 mb-4 flex gap-2 items-center text-sm sm:text-base">
        <BarChart3 className="w-4 h-4 text-brand-600" />
        {title}
      </h2>
      {rows.length ? (
        <div className="space-y-2">
          {rows.map(([a, b]) => (
            <div
              className="flex justify-between items-center py-2 px-3 rounded-xl bg-slate-50 hover:bg-slate-100/80 transition-colors text-sm"
              key={String(a)}
            >
              <span className="text-slate-700 font-semibold capitalize text-xs sm:text-sm">{a}</span>
              <span className="font-black text-slate-900 bg-white border border-slate-200 px-2.5 py-0.5 rounded-lg text-xs shadow-2xs">
                {b}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-slate-400 py-6 text-center font-medium">No analytics data available yet</p>
      )}
    </div>
  );
}

export function Table({ headers, children }: { headers: string[]; children: ReactNode }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50/90 border-b border-slate-200/80">
            <tr>
              {headers.map(h => (
                <th key={h} className="px-4 py-3.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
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
        <div className="h-24 bg-slate-200 rounded-2xl w-1/4 shadow-sm border border-slate-100"></div>
        <div className="h-24 bg-slate-200 rounded-2xl w-1/4 shadow-sm border border-slate-100"></div>
        <div className="h-24 bg-slate-200 rounded-2xl w-1/4 shadow-sm border border-slate-100"></div>
        <div className="h-24 bg-slate-200 rounded-2xl w-1/4 shadow-sm border border-slate-100"></div>
      </div>
      <div className="h-[400px] bg-slate-200 rounded-2xl w-full shadow-sm border border-slate-100 mt-4"></div>
    </div>
  );
}
