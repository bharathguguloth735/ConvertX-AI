import React from 'react';
import { Sliders } from 'lucide-react';

interface Operation {
  id: string;
  title: string;
  description: string;
  icon: React.ElementType;
  accept: string;
  badge: string;
  targetExt: string;
}

interface BatchOperationSelectorProps {
  operations: Operation[];
  selectedOp: string;
  isProcessing: boolean;
  quality: number;
  onSelectOp: (id: string) => void;
  onSetQuality: (q: number) => void;
}

export const BatchOperationSelector: React.FC<BatchOperationSelectorProps> = ({
  operations,
  selectedOp,
  isProcessing,
  quality,
  onSelectOp,
  onSetQuality,
}) => {
  return (
    <div className="bg-white/90 backdrop-blur-md border border-slate-200/90 rounded-2xl p-3.5 sm:p-5 shadow-xs">
      <div className="flex items-center justify-between mb-3.5 sm:mb-4">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-2">
          <span className="w-5 h-5 shrink-0 rounded-full bg-indigo-600 text-white flex items-center justify-center text-xs font-bold">2</span>
          <span className="min-w-0 leading-snug">Choose Conversion Mode &amp; Pipeline</span>
        </h2>
      </div>

      {/* Operation Cards */}
      <div className="space-y-2.5">
        {operations.map((op) => {
          const IconComponent = op.icon;
          const isSelected = selectedOp === op.id;
          return (
            <div
              key={op.id}
              onClick={() => { if (!isProcessing) onSelectOp(op.id); }}
              className={`p-3 sm:p-3.5 rounded-xl border cursor-pointer transition-all flex items-start gap-3 ${
                isSelected
                  ? 'bg-indigo-50/80 border-indigo-500 ring-2 ring-indigo-500/20 shadow-xs'
                  : 'bg-slate-50/70 border-slate-200/80 hover:border-slate-300 hover:bg-white'
              }`}
            >
              <div className={`p-2 rounded-lg mt-0.5 shrink-0 transition-colors ${isSelected ? 'bg-indigo-600 text-white shadow-xs' : 'bg-white text-slate-600 border border-slate-200/80'}`}>
                <IconComponent className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2 mb-0.5">
                  <span className={`text-sm font-semibold min-w-0 leading-snug ${isSelected ? 'text-indigo-950' : 'text-slate-800'}`}>{op.title}</span>
                  <span className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded border whitespace-nowrap shrink-0 ${
                    isSelected ? 'bg-indigo-100 text-indigo-700 border-indigo-200' : 'bg-white text-slate-500 border-slate-200'
                  }`}>
                    {op.badge}
                  </span>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed line-clamp-2 font-normal">{op.description}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Compression Presets for image_compress */}
      {selectedOp === 'image_compress' && (
        <div className="mt-4 pt-4 border-t border-slate-200">
          <div className="flex justify-between items-center mb-2.5">
            <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>Compression Level</span>
            </label>
            <span className="text-xs font-bold text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-full border border-indigo-200 whitespace-nowrap shrink-0">
              {quality}% Quality
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
            {[
              { q: 60, label: 'Small File', sub: '60% • Max savings' },
              { q: 75, label: 'Balanced', sub: '75% • Recommended' },
              { q: 90, label: 'High Quality', sub: '90% • Crisp photo' },
            ].map((p) => (
              <button
                key={p.q}
                type="button"
                onClick={() => onSetQuality(p.q)}
                className={`p-2 sm:p-2.5 rounded-xl border text-center transition-all cursor-pointer min-w-0 ${
                  quality === p.q
                    ? 'bg-indigo-50 border-indigo-500 text-indigo-900 ring-2 ring-indigo-500/20 shadow-2xs'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <div className="text-[11px] sm:text-xs font-bold truncate">{p.label}</div>
                <div className="text-[10px] text-slate-400 mt-0.5 leading-tight">{p.sub}</div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
