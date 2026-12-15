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
  Highlighter,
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
    <header className="sticky top-[56px] sm:top-[60px] md:top-[64px] z-30 w-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/90 dark:border-slate-800 px-2.5 sm:px-4 py-2 shadow-2xs">
      <div className="max-w-[1440px] mx-auto flex flex-col gap-2">
        {/* Top Row: Document Info & Primary Actions (Always visible on both PC and Mobile) */}
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
            <BackToToolsButton
              defaultCategory="pdf"
              label="Back"
              className="text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 px-2.5 sm:px-3 py-1.5 rounded-full border border-slate-200/60 dark:border-slate-700 transition cursor-pointer shrink-0"
            />
            <button
              type="button"
              onClick={onResetDocument}
              className="text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200/60 dark:border-slate-700 px-2.5 sm:px-3 py-1.5 rounded-full transition cursor-pointer whitespace-nowrap shrink-0"
              title="Change document"
            >
              Change PDF
            </button>

            <div className="h-4 w-px bg-slate-300 dark:bg-slate-700 hidden sm:block mx-0.5 shrink-0" />

            <div className="hidden sm:flex items-center gap-1.5 min-w-0">
              <span
                className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate max-w-[160px] md:max-w-[260px] lg:max-w-[360px]"
                title={file.name}
              >
                {file.name}
              </span>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full border border-slate-200/60 dark:border-slate-700 whitespace-nowrap shrink-0">
                {(file.size / 1024).toFixed(0)} KB
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={handleUndo}
              disabled={historyLength === 0}
              className="h-8 px-2.5 flex items-center justify-center gap-1 rounded-full border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 transition shadow-2xs cursor-pointer shrink-0 text-xs font-semibold"
              title="Undo last edit (Ctrl+Z)"
              aria-label="Undo last edit"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Undo</span>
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
              <span className="sm:hidden">Save PDF</span>
              <span className="hidden sm:inline">Save &amp; Download PDF</span>
            </button>
          </div>
        </div>

        {/* Second Row: Tools Palette (Horizontally scrollable on mobile, cleanly centered/wrapped on PC) */}
        <div className="w-full overflow-x-auto no-scrollbar">
          <div className="inline-flex md:flex md:flex-wrap md:justify-center items-center bg-slate-100/90 dark:bg-slate-800/80 p-1 rounded-2xl md:rounded-full border border-slate-200/90 dark:border-slate-700 shadow-2xs gap-1 min-w-max md:min-w-0 md:w-fit md:mx-auto">
            <button
              type="button"
              onClick={() => {
                setActiveTool('edit_text');
                setSelectedElementId(null);
              }}
              className={`px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeTool === 'edit_text'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-700/60'
              }`}
              title="Click any word or letter on the PDF to edit in real time"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit Text</span>
            </button>

            {/* Granularity switch: Word vs Line */}
            <div className="flex items-center bg-white dark:bg-slate-900 p-0.5 rounded-full border border-slate-200 dark:border-slate-700 shadow-2xs shrink-0">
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
                    ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                    : 'text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400'
                }`}
                title="Click any individual word or number to edit in real time"
              >
                <span>Word</span>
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
                    ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                    : 'text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400'
                }`}
                title="Click any full line or phrase to edit together"
              >
                <span>Line</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setActiveTool('add_text');
                setSelectedElementId(null);
              }}
              className={`px-2.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeTool === 'add_text'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-700/60'
              }`}
              title="Click anywhere to add a new text box"
            >
              <Type className="w-3.5 h-3.5" />
              <span>Add Text</span>
            </button>

            <button
              type="button"
              onClick={() => setShowFindReplace((prev) => !prev)}
              className={`px-2.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                showFindReplace
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-700/60'
              }`}
              title="Find and replace words across document"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Find &amp; Replace</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSigModal(true)}
              className="px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1 text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-300 dark:border-emerald-700 shadow-2xs transition-all cursor-pointer whitespace-nowrap shrink-0"
              title="Draw, type, or upload signature"
            >
              <PenTool className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Signature</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTool('date');
                setSelectedElementId(null);
              }}
              className={`px-2.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeTool === 'date'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-700/60'
              }`}
              title="Click to place date stamp"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Date</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTool('checkbox');
                setSelectedElementId(null);
              }}
              className={`px-2.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeTool === 'checkbox'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-700/60'
              }`}
              title="Click to place checkmark"
            >
              <CheckSquare className="w-3.5 h-3.5" />
              <span>Check</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTool('whiteout');
                setSelectedElementId(null);
              }}
              className={`px-2.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeTool === 'whiteout'
                  ? 'bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900 shadow-xs'
                  : 'text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-700/60'
              }`}
              title="Click to place whiteout eraser block"
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>Whiteout</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTool('highlight');
                setSelectedElementId(null);
              }}
              className={`px-2.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeTool === 'highlight'
                  ? 'bg-amber-500 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-700/60'
              }`}
              title="Click to place highlight block"
            >
              <Highlighter className="w-3.5 h-3.5" />
              <span>Highlight</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};

export default StudioActionBar;
