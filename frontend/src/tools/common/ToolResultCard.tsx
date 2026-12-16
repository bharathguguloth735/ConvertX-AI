import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  CheckCircle2, Zap, Download, Check, Copy, RefreshCw, FileText,
  ShieldCheck, Lock, ChevronLeft, ChevronRight, Maximize2, Minimize2, Code2, Eye, ExternalLink
} from 'lucide-react';
import { MediaPreviewModal, MediaPreviewKind, openMediaSourceInNewTab } from './MediaPreviewModal';
import { getDownloadUrlWithToken } from '@/utils/downloadHelper';
import { copyTextToClipboard } from '@/utils/clipboard';
import { buildFinalFilename } from './CustomOutputNameField';
import { SubscriptionDownloadGate } from '@/components/SubscriptionDownloadGate';
import { useToolSubscriptionGate } from '@/hooks/useToolSubscriptionGate';

interface ParsedPreviewPage {
  pageNumber: number;
  content: string;
}

function parseExtractedPreviewPages(rawText: string): ParsedPreviewPage[] {
  const normalized = rawText.replace(/\r\n/g, '\n');
  const txtRegex = /^---\s*Page\s+(\d+)\s*---\s*$/gm;
  const mdRegex = /^##\s+Page\s+(\d+)\s*$/gm;

  const txtMatches = Array.from(normalized.matchAll(txtRegex));
  const mdMatches = Array.from(normalized.matchAll(mdRegex));
  const matches = txtMatches.length >= mdMatches.length ? txtMatches : mdMatches;

  if (matches.length === 0) {
    return [{ pageNumber: 1, content: normalized.trim() }];
  }

  return matches.map((match, idx) => {
    const startIdx = (match.index || 0) + match[0].length;
    const endIdx = idx + 1 < matches.length ? (matches[idx + 1].index || normalized.length) : normalized.length;
    return {
      pageNumber: parseInt(match[1], 10) || idx + 1,
      content: normalized.slice(startIdx, endIdx).trim(),
    };
  });
}

function renderFormattedMarkdownPreview(md: string): React.ReactNode {
  const blocks = md.split(/\n{2,}/).filter((b) => b.trim().length > 0);
  return (
    <div className="space-y-2.5 text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
      {blocks.map((block, idx) => {
        const trimmed = block.trim();
        if (trimmed.startsWith('# ')) {
          return (
            <h3 key={idx} className="text-sm font-black text-slate-900 dark:text-white border-b border-slate-200 dark:border-slate-700 pb-1">
              {trimmed.slice(2)}
            </h3>
          );
        }
        if (trimmed.startsWith('## ')) {
          return (
            <h4 key={idx} className="text-xs font-extrabold text-brand-700 dark:text-brand-400 uppercase tracking-wide pt-1">
              {trimmed.slice(3)}
            </h4>
          );
        }
        if (trimmed.startsWith('### ')) {
          return (
            <h5 key={idx} className="text-xs font-bold text-slate-900 dark:text-white">
              {trimmed.slice(4)}
            </h5>
          );
        }
        const lines = trimmed.split('\n');
        if (lines.every((l) => l.trim().startsWith('|') && l.trim().endsWith('|')) && lines.length >= 2) {
          const tableRows = lines
            .filter((l) => !/^\|[\s:-|]+\|$/.test(l.trim()))
            .map((l) =>
              l
                .trim()
                .slice(1, -1)
                .split('|')
                .map((cell) => cell.trim())
            );
          return (
            <div key={idx} className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
              <table className="w-full text-[11px] border-collapse">
                <tbody>
                  {tableRows.map((row, rIdx) => (
                    <tr
                      key={rIdx}
                      className={
                        rIdx === 0
                          ? 'bg-slate-100 dark:bg-slate-800 font-bold text-slate-900 dark:text-white'
                          : 'border-t border-slate-200/80 dark:border-slate-700/80'
                      }
                    >
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="px-2 py-1 border-r last:border-r-0 border-slate-200/70 dark:border-slate-700/70">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        if (lines.every((l) => /^\s*[-*]\s+/.test(l))) {
          return (
            <ul key={idx} className="list-disc pl-5 space-y-1">
              {lines.map((l, lIdx) => (
                <li key={lIdx}>{l.replace(/^\s*[-*]\s+/, '')}</li>
              ))}
            </ul>
          );
        }
        return (
          <p key={idx} className="whitespace-pre-wrap">
            {trimmed}
          </p>
        );
      })}
    </div>
  );
}

export interface ToolResultCardProps {
  result: Record<string, unknown>;
  resultRenderer?: (result: unknown) => React.ReactNode;
  onCopyLink: () => void;
  isCopied: boolean;
  isCopyingLink?: boolean;
  readyShareUrl?: string | null;
  onReset: () => void;
  customFilename?: string;
  targetExtension?: string;
  showSecurityFooter?: boolean;
  toolId?: string;
  toolName?: string;
  isMediaPreviewOpen?: boolean;
  onMediaPreviewOpenChange?: (open: boolean) => void;
}

export const ToolResultCard: React.FC<ToolResultCardProps> = ({
  result,
  resultRenderer,
  onCopyLink,
  isCopied,
  isCopyingLink = false,
  readyShareUrl = null,
  onReset,
  customFilename,
  targetExtension,
  showSecurityFooter = true,
  toolId,
  toolName,
  isMediaPreviewOpen,
  onMediaPreviewOpenChange,
}) => {
  const { t } = useTranslation();
  const gate = useToolSubscriptionGate(toolId, toolName);
  const [isContentCopied, setIsContentCopied] = useState(false);
  const [isFilenameCopied, setIsFilenameCopied] = useState(false);
  const [selectedPreviewPage, setSelectedPreviewPage] = useState<'all' | number>('all');
  const [isPreviewExpanded, setIsPreviewExpanded] = useState(false);
  const [mdViewMode, setMdViewMode] = useState<'formatted' | 'raw'>('raw');
  const [internalMediaModalOpen, setInternalMediaModalOpen] = useState(false);
  const navigate = useNavigate();

  const resolvedMediaModalOpen = isMediaPreviewOpen ?? internalMediaModalOpen;
  const setMediaModalOpen = (open: boolean) => {
    if (onMediaPreviewOpenChange) {
      onMediaPreviewOpenChange(open);
    } else {
      setInternalMediaModalOpen(open);
    }
  };

  const fallbackName = String(result.filename || 'converted_file');
  const serverExt = fallbackName.includes('.') ? fallbackName.split('.').pop()?.toLowerCase() : undefined;
  const ext = (targetExtension || serverExt || 'pdf').toLowerCase().replace(/^\./, '');
  const effectiveFilename = customFilename && customFilename.trim()
    ? buildFinalFilename(customFilename, fallbackName, ext)
    : fallbackName;

  const isMarkdownOutput = ext === 'md';
  const rawPreviewText = result.text_preview ? String(result.text_preview) : '';
  const parsedPages = useMemo(
    () => (rawPreviewText ? parseExtractedPreviewPages(rawPreviewText) : []),
    [rawPreviewText]
  );

  const displayedPreviewText = useMemo(() => {
    if (!rawPreviewText) return '';
    if (selectedPreviewPage === 'all' || parsedPages.length <= 1) {
      return rawPreviewText;
    }
    const found = parsedPages.find((p) => p.pageNumber === selectedPreviewPage);
    return found ? found.content : rawPreviewText;
  }, [rawPreviewText, selectedPreviewPage, parsedPages]);

  const wordCount = useMemo(() => {
    const target = displayedPreviewText.trim();
    return target ? target.split(/\s+/).filter(Boolean).length : 0;
  }, [displayedPreviewText]);

  const handleCopyContent = async () => {
    if (!displayedPreviewText) return;
    if (await copyTextToClipboard(displayedPreviewText)) {
      setIsContentCopied(true);
      setTimeout(() => setIsContentCopied(false), 2000);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96, y: 12 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="space-y-4"
    >
      {/* Swiss Crimson & Clean Studio Result Card */}
      <div className="relative overflow-hidden rounded-3xl p-5 sm:p-6 border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-4 sm:space-y-5 text-left">
        {/* Subtle Ambient Red Tint */}
        <div className="absolute -top-16 -right-16 w-36 h-36 bg-red-500/[0.02] rounded-full blur-2xl pointer-events-none" />

        {/* Header with Success Icon, Badge & Filename */}
        <div className="relative flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/90 dark:border-emerald-800 flex items-center justify-center flex-shrink-0 shadow-2xs">
            <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-0.5">
              <h4 className="text-slate-900 dark:text-white font-black text-base sm:text-lg">{t('common.processingComplete', 'Processing Complete!')}</h4>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 border border-brand-200/80 dark:border-brand-800 shadow-2xs">
                <Check className="w-2.5 h-2.5 text-brand-600 dark:text-brand-400" />
                {t('common.ready', 'Ready')}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <p className="text-slate-500 dark:text-slate-400 text-xs font-mono truncate max-w-xs sm:max-w-md font-medium" title={effectiveFilename}>
                {effectiveFilename}
              </p>
              <button
                type="button"
                onClick={async () => {
                  if (await copyTextToClipboard(effectiveFilename)) {
                    setIsFilenameCopied(true);
                    setTimeout(() => setIsFilenameCopied(false), 2000);
                  }
                }}
                className="text-slate-400 hover:text-brand-600 p-0.5 rounded transition cursor-pointer"
                title="Copy filename"
              >
                {isFilenameCopied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
              </button>
            </div>
          </div>
        </div>

        {/* Performance & Quality Metrics Deck (3 Columns) */}
        <div className="grid grid-cols-3 gap-2 text-center text-xs">
          <div className="p-2.5 sm:p-3 rounded-2xl bg-slate-50/70 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs">
            <div className="text-slate-400 text-[10px] uppercase font-bold tracking-wider">{t('common.speed', 'Speed')}</div>
            <div className="text-brand-700 dark:text-brand-400 font-extrabold text-xs sm:text-sm mt-0.5 flex items-center justify-center gap-1 font-mono">
              <Zap className="w-3.5 h-3.5 text-amber-500 fill-amber-500 flex-shrink-0" />
              <span>{String(result.processing_time_sec || '0.4')}s</span>
            </div>
          </div>
          <div className="p-2.5 sm:p-3 rounded-2xl bg-slate-50/70 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs">
            <div className="text-slate-400 text-[10px] uppercase font-bold tracking-wider">Output Size</div>
            <div className="text-slate-900 dark:text-white font-extrabold text-xs sm:text-sm mt-0.5 font-mono">
              {result.size ? (
                (result.size as number) > 1024 * 1024
                  ? `${((result.size as number) / 1024 / 1024).toFixed(2)} MB`
                  : `${Math.round((result.size as number) / 1024)} KB`
              ) : (
                'Optimized'
              )}
            </div>
          </div>
          <div className="p-2.5 sm:p-3 rounded-2xl bg-slate-50/70 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs">
            <div className="text-slate-400 text-[10px] uppercase font-bold tracking-wider">Privacy</div>
            <div className="text-emerald-700 dark:text-emerald-400 font-extrabold text-xs sm:text-sm mt-0.5 flex items-center justify-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
              <span>Secure</span>
            </div>
          </div>
        </div>

        {/* Text/Markdown Content Preview (if returned) */}
        {Boolean(rawPreviewText) && (
          <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-850 p-3.5 space-y-2.5 text-left shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex items-center gap-1.5 font-mono text-[11px] uppercase text-brand-700 dark:text-brand-400 font-bold">
                  <FileText className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
                  <span>{isMarkdownOutput ? 'Extracted Markdown Preview' : 'Extracted Text Preview'}</span>
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700">
                  {parsedPages.length > 1 ? `${parsedPages.length} Pages • ` : ''}
                  {wordCount.toLocaleString()} words
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {isMarkdownOutput && (
                  <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700">
                    <button
                      type="button"
                      onClick={() => setMdViewMode('raw')}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer ${mdViewMode === 'raw'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-700'
                        }`}
                    >
                      <Code2 className="w-3 h-3" />
                      <span>Raw</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMdViewMode('formatted')}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer ${mdViewMode === 'formatted'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-700'
                        }`}
                    >
                      <Eye className="w-3 h-3" />
                      <span>Formatted</span>
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setIsPreviewExpanded((prev) => !prev)}
                  className="text-[11px] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white font-semibold flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                  aria-label={isPreviewExpanded ? 'Collapse preview' : 'Expand preview'}
                >
                  {isPreviewExpanded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
                  <span>{isPreviewExpanded ? 'Compact' : 'Expand'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyContent}
                  className="text-[11px] text-brand-700 dark:text-brand-300 hover:text-brand-800 dark:hover:text-brand-200 font-bold flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand-50 dark:bg-brand-950/60 hover:bg-brand-100 dark:hover:bg-brand-900/60 transition-colors cursor-pointer"
                >
                  {isContentCopied ? (
                    <>
                      <Check className="w-3 h-3 text-brand-600 dark:text-brand-400" />
                      <span className="text-brand-700 dark:text-brand-300">{t('common.copied', 'Copied!')}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3 text-brand-600 dark:text-brand-400" />
                      <span>{isMarkdownOutput ? 'Copy Markdown' : t('common.copyText', 'Copy Text')}</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Page-by-page verification filter bar for multi-page documents */}
            {parsedPages.length > 1 && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 text-[11px]">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedPreviewPage('all')}
                    className={`px-2 py-0.5 rounded-lg font-bold transition-colors cursor-pointer ${selectedPreviewPage === 'all'
                      ? 'bg-brand-600 text-white shadow-2xs'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                      }`}
                  >
                    All Pages
                  </button>

                  <select
                    aria-label="Verify extracted page"
                    value={selectedPreviewPage === 'all' ? 'all' : String(selectedPreviewPage)}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedPreviewPage(val === 'all' ? 'all' : parseInt(val, 10));
                    }}
                    className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-0.5 text-[11px] font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-brand-500"
                  >
                    <option value="all">All Pages (1–{parsedPages.length})</option>
                    {parsedPages.map((pg) => (
                      <option key={pg.pageNumber} value={String(pg.pageNumber)}>
                        Page {pg.pageNumber}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedPreviewPage === 'all') {
                        setSelectedPreviewPage(parsedPages[0].pageNumber);
                      } else {
                        const idx = parsedPages.findIndex((p) => p.pageNumber === selectedPreviewPage);
                        if (idx > 0) setSelectedPreviewPage(parsedPages[idx - 1].pageNumber);
                      }
                    }}
                    disabled={selectedPreviewPage === parsedPages[0]?.pageNumber}
                    className="p-1 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                    aria-label="Previous extracted page"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedPreviewPage === 'all') {
                        setSelectedPreviewPage(parsedPages[0].pageNumber);
                      } else {
                        const idx = parsedPages.findIndex((p) => p.pageNumber === selectedPreviewPage);
                        if (idx >= 0 && idx < parsedPages.length - 1) {
                          setSelectedPreviewPage(parsedPages[idx + 1].pageNumber);
                        }
                      }
                    }}
                    disabled={selectedPreviewPage === parsedPages[parsedPages.length - 1]?.pageNumber}
                    className="p-1 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                    aria-label="Next extracted page"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {isMarkdownOutput && mdViewMode === 'formatted' ? (
              <div
                className={`bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 rounded-xl p-3.5 overflow-y-auto select-text ${isPreviewExpanded ? 'max-h-[460px]' : 'max-h-56'
                  }`}
              >
                {renderFormattedMarkdownPreview(displayedPreviewText)}
              </div>
            ) : (
              <pre
                className={`text-xs font-mono text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 rounded-xl p-3 overflow-y-auto whitespace-pre-wrap select-all font-medium leading-relaxed ${isPreviewExpanded ? 'max-h-[460px]' : 'max-h-56'
                  }`}
              >
                {displayedPreviewText}
              </pre>
            )}
          </div>
        )}

        {/* Custom Result Content (e.g. Split Parts list) */}
        {resultRenderer ? (resultRenderer as any)(result) : null}

        {/* Media Output Verification Actions (Video & Audio outputs only) */}
        {Boolean(result.download_url) && !gate.isSubscriptionLocked && /\.(mp4|mov|avi|mkv|webm|mp3|wav|aac|ogg|flac|m4a|opus)$/i.test(effectiveFilename) && (() => {
          const mediaOutputKind: MediaPreviewKind = /\.(mp4|mov|avi|mkv|webm)$/i.test(effectiveFilename) ? 'video' : 'audio';
          const mediaDownloadUrl = getDownloadUrlWithToken(String(result.download_url), effectiveFilename);
          return (
            <>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMediaModalOpen(true)}
                  aria-label={`Open ${effectiveFilename}`}
                  className={`flex-1 py-2.5 px-3 rounded-xl border font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    mediaOutputKind === 'audio'
                      ? 'border-violet-200 dark:border-violet-800 bg-violet-50/90 dark:bg-violet-950/50 hover:bg-violet-100 dark:hover:bg-violet-900/60 text-violet-700 dark:text-violet-300'
                      : 'border-rose-200 dark:border-rose-800 bg-rose-50/90 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5 shrink-0" />
                  <span>{mediaOutputKind === 'audio' ? 'Open Output Audio' : 'Open Output Video'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => openMediaSourceInNewTab(mediaDownloadUrl)}
                  aria-label={`Open ${effectiveFilename} in new tab`}
                  title="Open in New Tab"
                  className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-brand-50 dark:hover:bg-brand-950/50 hover:border-brand-200 text-slate-700 dark:text-slate-200 transition cursor-pointer shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              </div>
              <MediaPreviewModal
                isOpen={resolvedMediaModalOpen}
                mediaType={mediaOutputKind}
                title={effectiveFilename}
                previewUrl={mediaDownloadUrl}
                badgeText={mediaOutputKind === 'audio' ? 'Processed Audio' : 'Processed Video'}
                sizeBytes={typeof result.size === 'number' ? result.size : null}
                subtitle={mediaOutputKind === 'audio' ? 'Output Audio Verification' : 'Output Video Verification'}
                onOpenInNewTab={() => openMediaSourceInNewTab(mediaDownloadUrl)}
                onClose={() => setMediaModalOpen(false)}
              />
            </>
          );
        })()}

        {/* Primary Download Button with Swiss Crimson (gated at download if tool requires subscription) */}
        {result.download_url && (
          <SubscriptionDownloadGate gate={gate} actionLabel="downloading this converted file">
            <a
              id="download-result-btn"
              href={getDownloadUrlWithToken(String(result.download_url), effectiveFilename)}
              download={effectiveFilename}
              className="w-full py-4 px-6 text-sm sm:text-base font-black flex items-center justify-center gap-2.5 rounded-2xl bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white shadow-md shadow-brand-500/25 cursor-pointer hover:scale-[1.01] active:scale-[0.99] transition-all"
            >
              <Download className="w-5 h-5 flex-shrink-0" />
              <span>{t('common.downloadOutput', 'Download Output File')}</span>
              <span className="text-[10px] uppercase font-mono px-2.5 py-0.5 rounded-lg bg-white/20 text-white font-extrabold shrink-0">
                {effectiveFilename.split('.').pop() || 'FILE'}
              </span>
            </a>
          </SubscriptionDownloadGate>
        )}

        {/* Secondary Actions: Copy Link (only when download is unlocked), Ask AI, Convert Another */}
        <div className={`grid grid-cols-1 ${Boolean(result.download_url) && !gate.isSubscriptionLocked ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-2 pt-1`}>
          {Boolean(result.download_url) && !gate.isSubscriptionLocked && (
            <button
              type="button"
              disabled={isCopyingLink}
              onClick={onCopyLink}
              className="py-2.5 px-3 rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-2xs disabled:opacity-60"
            >
              {isCopied ? <Check className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" /> : <Copy className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />}
              <span>
                {isCopyingLink
                  ? t('common.preparingLink', 'Preparing Link...')
                  : isCopied
                    ? t('common.linkCopied', 'Link Copied')
                    : t('common.copyLink', 'Copy Link')}
              </span>
            </button>
          )}

          {/* 1-Tap Handoff to AI Document Assistant */}
          <button
            type="button"
            onClick={() => navigate('/tools/ai/ask-document')}
            className="py-2.5 px-3 rounded-xl border border-slate-200/90 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-750 text-slate-800 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
            title="Chat with this document using AI"
          >
            <span>{t('common.askAiAboutFile', 'Ask AI About File')}</span>
          </button>

          <button
            type="button"
            onClick={onReset}
            id="process-again-btn"
            className="py-2.5 px-3 rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
          >
            <RefreshCw className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            <span>{t('common.convertAnother', 'Convert Another')}</span>
          </button>
        </div>

        {readyShareUrl && !gate.isSubscriptionLocked && (
          <div className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
            <input
              type="text"
              readOnly
              value={readyShareUrl}
              onFocus={(e) => e.currentTarget.select()}
              aria-label="Shareable download link"
              className="flex-1 min-w-0 bg-transparent text-[11px] font-mono text-slate-700 dark:text-slate-200 focus:outline-none select-all"
            />
            <button
              type="button"
              onClick={onCopyLink}
              className="px-2.5 py-1 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-bold shrink-0 cursor-pointer"
            >
              {isCopied ? t('common.copied', 'Copied') : t('common.copy', 'Copy')}
            </button>
          </div>
        )}

        {/* Security & Lifecycle Guarantee */}
        {showSecurityFooter && (
          <div className="flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500 font-mono pt-2 border-t border-slate-100 dark:border-slate-800">
            <span className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
              <Lock className="w-3 h-3 text-slate-400" />
              <span>{t('common.autoDeletes', 'Auto-deletes in 2 hours')}</span>
            </span>
            <span className="text-slate-400">{t('common.zeroRetention', 'Zero-Retention SSL')}</span>
          </div>
        )}
      </div>
    </motion.div>
  );
};

export default ToolResultCard;
