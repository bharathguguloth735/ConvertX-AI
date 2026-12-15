import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Download } from 'lucide-react';
import { downloadFile } from '@/utils/downloadHelper';
import { SubscriptionDownloadGate } from '@/components/SubscriptionDownloadGate';
import type { ToolSubscriptionGateState } from '@/hooks/useToolSubscriptionGate';

interface DownloadSuccessDialogProps {
  downloadResult: {
    download_url: string;
    filename: string;
    size: number;
  } | null;
  onClose: () => void;
  gate?: ToolSubscriptionGateState;
}

export const DownloadSuccessDialog: React.FC<DownloadSuccessDialogProps> = ({
  downloadResult,
  onClose,
  gate,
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
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto border border-emerald-200/90 shadow-2xs">
              <Check className="w-7 h-7 stroke-[3] text-emerald-600" />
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

            <div className="flex flex-col gap-2 pt-2">
              {gate?.isSubscriptionLocked ? (
                <SubscriptionDownloadGate gate={gate} actionLabel="downloading the edited PDF">
                  <span />
                </SubscriptionDownloadGate>
              ) : (
                <button
                  type="button"
                  onClick={() => downloadFile(downloadResult.download_url, downloadResult.filename)}
                  className="w-full py-2.5 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white font-bold text-xs shadow-md shadow-brand-500/20 flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Again</span>
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer"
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
