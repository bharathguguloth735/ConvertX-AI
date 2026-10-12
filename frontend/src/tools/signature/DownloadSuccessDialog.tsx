import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Download } from 'lucide-react';
import { downloadFile } from '@/utils/downloadHelper';

interface DownloadSuccessDialogProps {
  downloadResult: {
    download_url: string;
    filename: string;
    size: number;
  } | null;
  onClose: () => void;
}

export const DownloadSuccessDialog: React.FC<DownloadSuccessDialogProps> = ({
  downloadResult,
  onClose,
}) => {
  return (
    <AnimatePresence>
      {downloadResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-md w-full p-6 text-center space-y-4"
          >
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto border border-emerald-200">
              <Check className="w-7 h-7 stroke-[3]" />
            </div>

            <div className="space-y-1">
              <h3 className="text-base font-extrabold text-slate-900">
                Document Successfully Edited & Flattened!
              </h3>
              <p className="text-xs text-slate-500">
                All text modifications, replacements, signatures, and form markings have been cleanly baked into your PDF.
              </p>
            </div>

            <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200 text-left text-xs space-y-1 font-mono">
              <div className="flex justify-between text-slate-700">
                <span className="text-slate-400">File:</span>
                <span className="font-bold truncate max-w-[200px]">{downloadResult.filename}</span>
              </div>
              <div className="flex justify-between text-slate-700">
                <span className="text-slate-400">Size:</span>
                <span>{(downloadResult.size / 1024).toFixed(0)} KB</span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => downloadFile(downloadResult.download_url, downloadResult.filename)}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md shadow-emerald-600/20 flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download Again</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition"
              >
                Continue Editing
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
