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
          className="bg-indigo-50 dark:bg-indigo-950/60 border-b border-indigo-200/80 dark:border-indigo-800/80 px-3 sm:px-4 py-3 overflow-hidden z-20"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleFindAndReplaceAll();
            }}
            className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2.5 text-xs"
          >
            <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-1 min-w-[140px] sm:flex-initial">
                <span className="font-bold text-indigo-900 dark:text-indigo-200 shrink-0">Find:</span>
                <input
                  type="text"
                  value={findQuery}
                  onChange={(e) => setFindQuery(e.target.value)}
                  placeholder="Word to find..."
                  className="w-full sm:w-44 bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-700 rounded-xl px-3 py-1.5 text-xs text-slate-800 dark:text-slate-100 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="flex items-center gap-2 flex-1 min-w-[140px] sm:flex-initial">
                <span className="font-bold text-indigo-900 dark:text-indigo-200 shrink-0">Replace:</span>
                <input
                  type="text"
                  value={replaceQuery}
                  onChange={(e) => setReplaceQuery(e.target.value)}
                  placeholder="Replacement text..."
                  className="w-full sm:w-44 bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-700 rounded-xl px-3 py-1.5 text-xs text-slate-800 dark:text-slate-100 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <button
                type="submit"
                className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Replace className="w-3.5 h-3.5" />
                <span>Replace All</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close find and replace"
              className="text-indigo-600 dark:text-indigo-300 hover:text-indigo-900 dark:hover:text-white p-1.5 rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-900/50 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </form>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default FindReplaceDrawer;
