import React from 'react';
import {
  Download,
  RotateCcw,
  PenTool,
  Type,
  Calendar,
  CheckSquare,
  Undo2,
  Eraser,
  Search,
  Edit3,
} from 'lucide-react';
import BackToToolsButton from '@/components/BackToToolsButton';
import { ActiveToolMode } from './types';

export interface StudioActionBarProps {
  file: File;
  activeTool: ActiveToolMode;
  setActiveTool: (tool: ActiveToolMode) => void;
  setSelectedElementId: (id: string | null) => void;
  granularity: 'word' | 'line';
  setGranularity: (g: 'word' | 'line') => void;
  showFindReplace: boolean;
  setShowFindReplace: React.Dispatch<React.SetStateAction<boolean>>;
  setShowSigModal: (show: boolean) => void;
  handleUndo: () => void;
  historyLength: number;
  handleSaveAndDownload: () => void;
  isExporting: boolean;
  onResetDocument: () => void;
}

export const StudioActionBar: React.FC<StudioActionBarProps> = ({
  file,
  activeTool,
  setActiveTool,
  setSelectedElementId,
  granularity,
  setGranularity,
  showFindReplace,
  setShowFindReplace,
  setShowSigModal,
  handleUndo,
  historyLength,
  handleSaveAndDownload,
  isExporting,
  onResetDocument,
}) => {
  return (
    <header className="sticky top-16 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/90 px-2 sm:px-4 py-2 shadow-2xs">
      <div className="w-full flex items-center justify-between flex-nowrap gap-1.5 sm:gap-2 lg:gap-3">
        {/* Left: Document Info & Back */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-nowrap min-w-0">
          <BackToToolsButton
            defaultCategory="pdf"
            label="Back"
            className="text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-2.5 sm:px-3 py-1.5 rounded-full border border-slate-200/60 transition cursor-pointer shrink-0"
          />
          <button
            onClick={onResetDocument}
            className="text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-200/60 px-2.5 sm:px-3 py-1.5 rounded-full transition cursor-pointer whitespace-nowrap shrink-0"
            title="Change document"
          >
            Change PDF
          </button>

          <div className="h-4 w-px bg-slate-300 hidden sm:block mx-0.5 shrink-0" />

          <div className="hidden sm:flex items-center gap-1.5 min-w-0">
            <span
              className="text-xs font-bold text-slate-800 truncate max-w-[80px] md:max-w-[130px] lg:max-w-[180px] shrink"
              title={file.name}
            >
              {file.name}
            </span>
            <span className="text-[10px] sm:text-[11px] font-medium text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded-full border border-slate-200/60 whitespace-nowrap shrink-0">
              {(file.size / 1024).toFixed(0)} KB
            </span>
          </div>
        </div>

        {/* Center: Tools Palette (Text Edit, New Text, Signature, Find, etc.) */}
        <div className="flex items-center bg-slate-100/90 p-0.5 sm:p-1 rounded-full border border-slate-200/90 shadow-2xs shrink-0 flex-nowrap gap-0.5">
          <button
            type="button"
            onClick={() => {
              setActiveTool('edit_text');
              setSelectedElementId(null);
            }}
            className={`px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              activeTool === 'edit_text'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-700 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
            title="Click any word or letter on the PDF to edit in real time"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Edit Text</span>
          </button>

          {/* Granularity switch: Word vs Line */}
          <div className="flex items-center bg-white p-0.5 rounded-full border border-slate-200 shadow-2xs mx-0.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setGranularity('word');
                setActiveTool('edit_text');
                setSelectedElementId(null);
              }}
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
                granularity === 'word' && activeTool === 'edit_text'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : granularity === 'word'
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-600 hover:text-blue-700'
              }`}
              title="Click any individual word or number to edit in real time"
            >
              <span>🔤</span>
              <span>Word Mode</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setGranularity('line');
                setActiveTool('edit_text');
                setSelectedElementId(null);
              }}
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
                granularity === 'line' && activeTool === 'edit_text'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : granularity === 'line'
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-600 hover:text-blue-700'
              }`}
              title="Click any full line or phrase to edit together"
            >
              <span>📄</span>
              <span>Line Mode</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setActiveTool('add_text');
              setSelectedElementId(null);
            }}
            className={`px-2 sm:px-2.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              activeTool === 'add_text'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-700 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
            title="Click anywhere to add a new text box"
          >
            <Type className="w-3.5 h-3.5" />
            <span>Add Text</span>
          </button>

          <button
            type="button"
            onClick={() => setShowFindReplace((prev) => !prev)}
            className={`px-2 sm:px-2.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              showFindReplace
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-700 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
            title="Find and replace words across document"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Find & Replace</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSigModal(true)}
            className="px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 shadow-2xs mx-0.5 transition-all cursor-pointer whitespace-nowrap shrink-0"
            title="Draw, type, or upload signature"
          >
            <PenTool className="w-3.5 h-3.5 text-emerald-600" />
            <span>Signature</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTool('date')}
            className={`px-2 sm:px-2.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              activeTool === 'date'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-700 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
            title="Click to place date stamp"
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Date</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTool('checkbox')}
            className={`px-2 sm:px-2.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              activeTool === 'checkbox'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-700 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
            title="Click to place checkmark"
          >
            <CheckSquare className="w-3.5 h-3.5" />
            <span>Check</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTool('whiteout')}
            className={`px-2 sm:px-2.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              activeTool === 'whiteout'
                ? 'bg-slate-800 text-white shadow-xs'
                : 'text-slate-700 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
            title="Click to place whiteout eraser block"
          >
            <Eraser className="w-3.5 h-3.5" />
            <span>Whiteout</span>
          </button>
        </div>

        {/* Right: Undo & Save */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-nowrap">
          <button
            type="button"
            onClick={handleUndo}
            disabled={historyLength === 0}
            className="w-8 h-8 flex items-center justify-center rounded-full border border-slate-200 text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 disabled:opacity-40 transition shadow-2xs cursor-pointer shrink-0"
            title="Undo last edit (Ctrl+Z)"
          >
            <Undo2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleSaveAndDownload}
            disabled={isExporting}
            className="px-3 sm:px-4 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm shadow-emerald-600/20 flex items-center gap-1.5 disabled:opacity-50 transition cursor-pointer shrink-0 whitespace-nowrap"
          >
            {isExporting ? (
              <RotateCcw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5 stroke-[2.5]" />
            )}
            <span>Save & Download PDF</span>
          </button>
        </div>
      </div>
    </header>
  );
};

export default StudioActionBar;
