import React from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, Download, FileCheck2, RefreshCw } from 'lucide-react';
import { BatchResultSummary } from './types';
import { getDownloadUrlWithToken, downloadFile } from '@/utils/downloadHelper';
import { SubscriptionDownloadGate } from '@/components/SubscriptionDownloadGate';
import { useToolSubscriptionGate } from '@/hooks/useToolSubscriptionGate';

interface BatchResultCardProps {
  result: BatchResultSummary;
  formatBytes: (bytes: number) => string;
  onExportManifest: () => void;
  onClearQueue: () => void;
  toolId?: string;
}

export const BatchResultCard: React.FC<BatchResultCardProps> = ({
  result,
  formatBytes,
  onExportManifest,
  onClearQueue,
  toolId = 'batch-converter',
}) => {
  const gate = useToolSubscriptionGate(toolId, 'Batch File Converter');
  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      className="mb-6 bg-emerald-50/90 border border-emerald-200 rounded-xl p-5 shadow-xs"
    >
      <div className={`flex flex-col ${gate.isSubscriptionLocked ? 'gap-4' : 'sm:flex-row sm:items-center sm:justify-between gap-4'}`}>
        <div>
          <div className="flex items-center space-x-2 text-emerald-800 font-bold text-sm mb-1">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Batch Conversion Completed!</span>
          </div>
          <p className="text-xs text-slate-700 font-medium">
            Successfully processed <span className="font-bold text-slate-900">{result.successfulCount}</span> of{' '}
            <span className="font-bold text-slate-900">{result.totalFiles}</span> files. Packaged into a compressed ZIP archive.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 font-mono">
            <span>Archive: {result.zipFilename}</span>
            <span>•</span>
            <span>Size: {formatBytes(result.zipSizeBytes)}</span>
          </div>
        </div>

        <div className={gate.isSubscriptionLocked ? 'space-y-2.5 w-full' : 'flex flex-wrap items-center gap-2'}>
          <SubscriptionDownloadGate gate={gate} actionLabel="downloading the processed .ZIP archive">
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={getDownloadUrlWithToken(result.zipDownloadUrl, result.zipFilename || `ConvertX_Batch_${Date.now()}.zip`)}
                download={result.zipFilename || `ConvertX_Batch_${Date.now()}.zip`}
                onClick={(e) => {
                  e.preventDefault();
                  downloadFile(result.zipDownloadUrl, result.zipFilename || `ConvertX_Batch_${Date.now()}.zip`);
                }}
                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-xs font-bold tracking-wide uppercase shadow-md shadow-emerald-600/25 flex items-center space-x-2 transition cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download .ZIP</span>
              </a>

              <button
                type="button"
                onClick={onExportManifest}
                className="p-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 border border-slate-200 shadow-2xs transition cursor-pointer"
                title="Download Audit Manifest (.JSON)"
              >
                <FileCheck2 className="w-4 h-4 text-indigo-600" />
              </button>
            </div>
          </SubscriptionDownloadGate>

          <button
            type="button"
            onClick={onClearQueue}
            className={`${gate.isSubscriptionLocked ? 'w-full py-2.5 px-4 flex items-center justify-center gap-1.5 text-xs font-bold' : 'p-2.5 self-start'} rounded-xl bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 border border-slate-200 shadow-2xs transition cursor-pointer`}
            title="Convert Another Batch"
          >
            <RefreshCw className="w-4 h-4" />
            {gate.isSubscriptionLocked && <span>Convert Another Batch</span>}
          </button>
        </div>
      </div>
    </motion.div>
  );
};
