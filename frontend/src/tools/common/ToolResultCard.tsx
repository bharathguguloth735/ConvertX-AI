import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle, Zap, Download, Check, Copy, RefreshCw, FileText } from 'lucide-react';
import { getDownloadUrlWithToken } from '@/utils/downloadHelper';
import toast from 'react-hot-toast';

export interface ToolResultCardProps {
  result: Record<string, unknown>;
  resultRenderer?: (result: unknown) => React.ReactNode;
  onCopyLink: () => void;
  isCopied: boolean;
  onReset: () => void;
}

export const ToolResultCard: React.FC<ToolResultCardProps> = ({
  result,
  resultRenderer,
  onCopyLink,
  isCopied,
  onReset,
}) => {
  const [isContentCopied, setIsContentCopied] = useState(false);

  const handleCopyContent = () => {
    if (!result.text_preview) return;
    navigator.clipboard.writeText(String(result.text_preview));
    setIsContentCopied(true);
    toast.success('Extracted content copied to clipboard!');
    setTimeout(() => setIsContentCopied(false), 2000);
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95, y: 10 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      className="space-y-5"
    >
      <div className="rounded-2xl p-5 border border-emerald-200 bg-gradient-to-b from-emerald-50/70 via-emerald-50/20 to-white space-y-4">
        {/* Header */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-600 border border-emerald-200 flex items-center justify-center flex-shrink-0 shadow-2xs">
            <CheckCircle className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <h4 className="text-slate-900 font-black text-base">Processing Complete!</h4>
            <p className="text-slate-500 text-xs font-mono truncate" title={String(result.filename || 'converted_file')}>
              {String(result.filename || 'Ready for download')}
            </p>
          </div>
        </div>

        {/* Performance Metric Pills */}
        <div className="grid grid-cols-2 gap-2 text-center text-xs font-mono">
          <div className="p-2.5 rounded-xl bg-white border border-slate-200/80">
            <div className="text-slate-400 text-[10px] uppercase">Engine Speed</div>
            <div className="text-emerald-600 font-bold text-sm mt-0.5 flex items-center justify-center gap-1">
              <Zap className="w-3.5 h-3.5" />
              <span>{String(result.processing_time_sec || '0.7')}s</span>
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-white border border-slate-200/80">
            <div className="text-slate-400 text-[10px] uppercase">Output Size</div>
            <div className="text-slate-800 font-bold text-sm mt-0.5">
              {result.size ? (
                (result.size as number) > 1024 * 1024
                  ? `${((result.size as number) / 1024 / 1024).toFixed(2)} MB`
                  : `${Math.round((result.size as number) / 1024)} KB`
              ) : (
                'Optimized'
              )}
            </div>
          </div>
        </div>

        {/* Text/Markdown Content Preview (if returned) */}
        {Boolean(result.text_preview) && (
          <div className="rounded-xl border border-slate-200 bg-white/90 p-3 space-y-2 text-left">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
              <span className="flex items-center gap-1.5 font-mono text-[11px] uppercase text-slate-600">
                <FileText className="w-3.5 h-3.5 text-brand-600" />
                <span>Extracted Content Preview</span>
              </span>
              <button
                type="button"
                onClick={handleCopyContent}
                className="text-[11px] text-brand-600 hover:text-brand-700 font-semibold flex items-center gap-1 px-2 py-0.5 rounded-md hover:bg-brand-50 transition-colors cursor-pointer"
              >
                {isContentCopied ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-600" />
                    <span className="text-emerald-600">Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy Text</span>
                  </>
                )}
              </button>
            </div>
            <pre className="text-xs font-mono text-slate-800 bg-slate-50 border border-slate-200/80 rounded-lg p-3 max-h-44 overflow-y-auto whitespace-pre-wrap select-all font-medium leading-relaxed">
              {String(result.text_preview)}
            </pre>
          </div>
        )}

        {/* Custom Result Content (e.g. Split Parts list) */}
        {resultRenderer ? (resultRenderer as any)(result) : null}

        {/* Primary Download Button */}
        {result.download_url && (
          <a
            id="download-result-btn"
            href={getDownloadUrlWithToken(
              String(result.download_url),
              result.filename ? String(result.filename) : undefined
            )}
            download={result.filename ? String(result.filename) : 'download'}
            onClick={() => {
              toast.success(`Downloading ${result.filename || 'file'}...`, { id: 'download-progress', duration: 2500 });
            }}
            className="btn-primary w-full py-4 text-base font-black flex items-center justify-center gap-2 rounded-2xl shadow-lg shadow-brand-500/25 cursor-pointer hover:scale-[1.01] transition-transform"
          >
            <Download className="w-5 h-5 flex-shrink-0" />
            <span>Download Output File</span>
            {Boolean(result.filename) && (
              <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-white/20 text-white font-bold shrink-0">
                {String(result.filename).split('.').pop() || 'FILE'}
              </span>
            )}
          </a>
        )}

        {/* Secondary Actions (Copy Link & Start Another) */}
        <div className="flex items-center gap-2 pt-1">
          {Boolean(result.download_url) && (
            <button
              type="button"
              onClick={onCopyLink}
              className="flex-1 py-2.5 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-500" />}
              <span>{isCopied ? 'Link Copied' : 'Copy Link'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onReset}
            id="process-again-btn"
            className="flex-1 py-2.5 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
            <span>Convert Another</span>
          </button>
        </div>
      </div>
    </motion.div>
  );
};

export default ToolResultCard;
