import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Replace, X } from 'lucide-react';

export interface FindReplaceDrawerProps {
  showFindReplace: boolean;
  findQuery: string;
  setFindQuery: (q: string) => void;
  replaceQuery: string;
  setReplaceQuery: (q: string) => void;
  handleFindAndReplaceAll: () => void;
  onClose: () => void;
}

export const FindReplaceDrawer: React.FC<FindReplaceDrawerProps> = ({
  showFindReplace,
  findQuery,
  setFindQuery,
  replaceQuery,
  setReplaceQuery,
  handleFindAndReplaceAll,
  onClose,
}) => {
  return (
    <AnimatePresence>
      {showFindReplace && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          className="bg-indigo-50 border-b border-indigo-200/80 px-4 py-3 overflow-hidden z-20"
        >
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3 flex-1 min-w-[280px]">
              <div className="flex items-center gap-2">
                <span className="font-bold text-indigo-900">Find:</span>
                <input
                  type="text"
                  value={findQuery}
                  onChange={(e) => setFindQuery(e.target.value)}
                  placeholder="Word to find in PDF..."
                  className="bg-white border border-indigo-200 rounded-xl px-3 py-1.5 text-xs text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="flex items-center gap-2">
                <span className="font-bold text-indigo-900">Replace:</span>
                <input
                  type="text"
                  value={replaceQuery}
                  onChange={(e) => setReplaceQuery(e.target.value)}
                  placeholder="Replacement text..."
                  className="bg-white border border-indigo-200 rounded-xl px-3 py-1.5 text-xs text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <button
                type="button"
                onClick={handleFindAndReplaceAll}
                className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer"
              >
                <Replace className="w-3.5 h-3.5" />
                <span>Replace All</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="text-indigo-600 hover:text-indigo-900 p-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default FindReplaceDrawer;
