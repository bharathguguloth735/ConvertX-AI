// ConvertXAI — Optical Character Recognition (OCR) Studio
import React, { useState, useCallback, useEffect, useRef } from 'react';
import { useDropzone } from 'react-dropzone';
import { useTranslation } from 'react-i18next';
import {
  ScanText,
  FileText,
  Download,
  Copy,
  Check,
  Loader2,
  FileCheck2,
  Languages,
  FileType,
  CheckCircle2,
  RefreshCw,
  X,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import api from '@/api/client';
import toast from 'react-hot-toast';
import { useAuthStore } from '@/store/authStore';
import BackToToolsButton from '@/components/BackToToolsButton';
import { SeoHead } from '@/components/SeoHead';
import { ToolDropZone, CustomOutputNameField, buildFinalFilename, GuestModeBanner } from './common';
import { SubscriptionDownloadGate, SubscriptionRequiredModal } from '@/components/SubscriptionDownloadGate';
import { useToolSubscriptionGate } from '@/hooks/useToolSubscriptionGate';
import { useToolKeyboardAndPaste } from '@/hooks/useToolKeyboardAndPaste';

export interface OCRResult {
  text: string;
  markdown: string;
  page_count: number;
  word_count: number;
  char_count: number;
  confidence: number;
  filename: string;
  language: string;
  elapsed_ms: number;
}

export type OCROutputFormat = 'text' | 'markdown' | 'docx' | 'searchable_pdf';

export const OCRTool: React.FC = () => {
  const { t } = useTranslation();
  const { isAuthenticated } = useAuthStore();
  const gate = useToolSubscriptionGate('ocr-pdf', 'OCR PDF & Image');
  const [showUpgradeModal, setShowUpgradeModal] = useState<boolean>(false);

  const [file, setFile] = useState<File | null>(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState<string | null>(null);
  const [language, setLanguage] = useState<string>('auto');
  const [outputFormat, setOutputFormat] = useState<OCROutputFormat>('text');
  const [contrastBoost, setContrastBoost] = useState<boolean>(true);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [result, setResult] = useState<OCRResult | null>(null);
  const [downloadResult, setDownloadResult] = useState<{ filename: string; blobUrl: string } | null>(null);
  const [activeTab, setActiveTab] = useState<'text' | 'markdown'>('text');
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const [hideGuestBanner, setHideGuestBanner] = useState<boolean>(false);
  const [customFilename, setCustomFilename] = useState<string>('');

  const resultContainerRef = useRef<HTMLDivElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);

  // Compute clean output extension
  const targetExtension = React.useMemo(() => {
    switch (outputFormat) {
      case 'docx':
        return 'docx';
      case 'searchable_pdf':
        return 'pdf';
      case 'markdown':
        return 'md';
      case 'text':
      default:
        return 'txt';
    }
  }, [outputFormat]);

  // Compute default output filename
  const defaultOutputName = React.useMemo(() => {
    if (!file) return `extracted_document.${targetExtension}`;
    const base = file.name.replace(/\.[^/.]+$/, '');
    return `${base}_ocr.${targetExtension}`;
  }, [file, targetExtension]);

  const onDrop = useCallback((acceptedFiles: File[]) => {
    if (acceptedFiles.length > 0) {
      const selected = acceptedFiles[0];
      setFile(selected);
      setResult(null);
      setDownloadResult(null);

      const url = URL.createObjectURL(selected);
      setFilePreviewUrl(url);
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf'],
      'image/*': ['.png', '.jpg', '.jpeg', '.webp', '.tiff', '.bmp'],
    },
    maxFiles: 1,
    multiple: false,
  });

  // Global Ctrl+V Paste, Enter to run OCR & Esc to reset via shared hook
  useToolKeyboardAndPaste({
    acceptExtensions: ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'tiff', 'bmp'],
    multiple: false,
    onPasteFiles: onDrop,
    pasteToastLabel: 'OCR Studio',
    unsupportedPasteMessage: 'Please paste a PDF or image file (PNG, JPG, WebP, TIFF, BMP).',
    onSubmit: () => handleProcessOCR(),
    canSubmit: Boolean(file && !isProcessing),
    onEscape: () => resetAll(),
    canEscape: Boolean(file && !isProcessing),
  });

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      if (filePreviewUrl) URL.revokeObjectURL(filePreviewUrl);
      if (downloadResult?.blobUrl) URL.revokeObjectURL(downloadResult.blobUrl);
    };
  }, [filePreviewUrl, downloadResult]);

  const resetAll = () => {
    if (filePreviewUrl) URL.revokeObjectURL(filePreviewUrl);
    if (downloadResult?.blobUrl) URL.revokeObjectURL(downloadResult.blobUrl);
    setFile(null);
    setFilePreviewUrl(null);
    setResult(null);
    setDownloadResult(null);
    setCustomFilename('');
  };

  const handleFormatChange = (fmt: OCROutputFormat) => {
    setOutputFormat(fmt);
  };

  const handleProcessOCR = async () => {
    if (!file) {
      toast.error(t('ocr.uploadPromptError', 'Please upload a document or image to process'));
      return;
    }

    setIsProcessing(true);
    const finalFilename = buildFinalFilename(customFilename, defaultOutputName, targetExtension);

    const formData = new FormData();
    formData.append('file', file);
    formData.append('language', language);
    formData.append('output_format', outputFormat);
    formData.append('contrast_boost', String(contrastBoost));
    formData.append('custom_filename', finalFilename);

    try {
      if (outputFormat === 'docx' || outputFormat === 'searchable_pdf') {
        const response = await api.post('/ocr/extract', formData, {
          responseType: 'blob',
          headers: { 'Content-Type': 'multipart/form-data' },
        });

        const mime =
          outputFormat === 'docx'
            ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
            : 'application/pdf';

        const blob = new Blob([response.data], { type: mime });
        const url = window.URL.createObjectURL(blob);
        if (!gate.isSubscriptionLocked) {
          const a = document.createElement('a');
          a.href = url;
          a.download = finalFilename;
          document.body.appendChild(a);
          a.click();
          a.remove();
          toast.success(`OCR processing complete! Downloaded ${finalFilename}`);
        } else {
          toast.success('OCR processing complete! Upgrade to download your file.');
        }

        setDownloadResult({
          filename: finalFilename,
          blobUrl: url,
        });
      } else {
        const response = await api.post<OCRResult>('/ocr/extract', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        setResult(response.data);
        setActiveTab(outputFormat === 'markdown' ? 'markdown' : 'text');
        toast.success('Text extracted successfully!');
      }

      // Smooth scroll to results
      setTimeout(() => {
        resultContainerRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
      }, 100);
    } catch (err: any) {
      let msg = 'Failed to extract text from document';
      if (err.response?.data instanceof Blob) {
        try {
          const errorText = await err.response.data.text();
          const parsed = JSON.parse(errorText);
          msg = parsed.detail || parsed.message || msg;
        } catch {
          msg = err.message || msg;
        }
      } else if (err.response?.data?.detail) {
        msg = err.response.data.detail;
      } else if (err.message) {
        msg = err.message;
      }
      toast.error(msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCopyText = async () => {
    if (!result) return;
    const textToCopy = activeTab === 'text' ? result.text : result.markdown;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setIsCopied(true);
      toast.success(t('ocr.copiedSuccess', 'Extracted text copied to clipboard!'));
      setTimeout(() => setIsCopied(false), 2000);
    } catch {
      toast.error(t('ocr.copyFailed', 'Could not copy to clipboard'));
    }
  };

  const handleDownloadText = () => {
    if (!result) return;
    if (gate.isSubscriptionLocked) {
      setShowUpgradeModal(true);
      return;
    }
    const isMd = activeTab === 'markdown';
    const textData = isMd ? result.markdown : result.text;
    const ext = isMd ? 'md' : 'txt';
    const mime = isMd ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8';
    const blob = new Blob([textData], { type: mime });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const finalFilename = buildFinalFilename(customFilename, defaultOutputName, ext);
    a.download = finalFilename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
    toast.success(`Downloaded ${finalFilename}`);
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  // Right Console Post-Upload Configuration Deck (Image 3) or Result Deck
  const extraFieldsNode = (
    <div className="space-y-4">
      {result ? (
        /* Result State: Extracted Text Deck */
        <div ref={resultContainerRef} className="space-y-4 animate-fadeIn">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <FileCheck2 className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-bold text-sm text-slate-900 dark:text-white">OCR Extracted</h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                  {result.page_count} page(s) • {result.word_count} words • {Math.round(result.confidence * 100)}% accuracy
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopyText}
                aria-label="Copy text to clipboard"
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                title="Copy text"
              >
                {isCopied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={handleDownloadText}
                aria-label="Download extracted text"
                className="p-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white shadow-sm transition-colors cursor-pointer"
                title={gate.isSubscriptionLocked ? 'Upgrade to download your file' : 'Download text file'}
              >
                {gate.isSubscriptionLocked ? <Lock className="w-4 h-4" /> : <Download className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {gate.isSubscriptionLocked && (
            <SubscriptionDownloadGate gate={gate} actionLabel="downloading extracted text/markdown">
              <span />
            </SubscriptionDownloadGate>
          )}
          <SubscriptionRequiredModal
            isOpen={showUpgradeModal}
            onClose={() => setShowUpgradeModal(false)}
            gate={gate}
            actionLabel="downloading extracted OCR output"
          />

          {/* View Switcher Tabs */}
          <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setActiveTab('text')}
              className={`flex-1 py-1.5 rounded-lg text-center transition-all cursor-pointer ${activeTab === 'text'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-400'
                }`}
            >
              Plain Text
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('markdown')}
              className={`flex-1 py-1.5 rounded-lg text-center transition-all cursor-pointer ${activeTab === 'markdown'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-400'
                }`}
            >
              Formatted Markdown
            </button>
          </div>

          {/* Monospace Text Area */}
          <div className="max-h-72 overflow-y-auto rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 font-mono text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap select-text leading-relaxed">
            {activeTab === 'text' ? result.text : result.markdown}
          </div>

          <div className="pt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setResult(null)}
              className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Modify Settings</span>
            </button>
            <button
              type="button"
              onClick={resetAll}
              className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>New Document</span>
            </button>
          </div>
        </div>
      ) : downloadResult ? (
        /* Result State: Binary File Download Deck (Word / PDF) */
        <div ref={resultContainerRef} className="space-y-4 animate-fadeIn">
          <div className="flex items-center gap-3 p-3 bg-emerald-50 dark:bg-emerald-950/40 rounded-2xl border border-emerald-200 dark:border-emerald-800">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-900/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h4 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white truncate">
                OCR Document Generated
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{downloadResult.filename}</p>
            </div>
          </div>

          <div className={`pt-2 flex flex-col ${gate.isSubscriptionLocked ? '' : 'sm:flex-row sm:items-center'} items-stretch gap-2`}>
            <div className="flex-1 min-w-0">
              <SubscriptionDownloadGate gate={gate} actionLabel="downloading the generated OCR file">
                <a
                  href={downloadResult.blobUrl}
                  download={downloadResult.filename}
                  className="w-full py-3 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs text-center flex items-center justify-center gap-1.5 shadow-md shadow-brand-500/25 transition-all"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Output</span>
                </a>
              </SubscriptionDownloadGate>
            </div>
            <button
              type="button"
              onClick={resetAll}
              className={`py-3 px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${gate.isSubscriptionLocked ? 'w-full' : 'self-start sm:self-auto'}`}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>New File</span>
            </button>
          </div>
        </div>
      ) : (
        /* Configuration State: Image 3 (OCR Parameters & Target Format) */
        <div className="space-y-4 animate-fadeIn">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
            <Languages className="w-4 h-4 text-brand-600 dark:text-brand-400" />
            <span>OCR PARAMETERS &amp; TARGET FORMAT</span>
          </div>

          {/* Recognition Language */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Recognition Language
            </label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs sm:text-sm focus:ring-2 focus:ring-brand-500 outline-none shadow-2xs"
            >
              <option value="auto">Auto-Detect Document Script</option>
              <option value="eng">English (Latin Script)</option>
              <option value="hin">Hindi (हिन्दी / Devanagari)</option>
              <option value="spa">Spanish (Español)</option>
              <option value="fra">French (Français)</option>
              <option value="deu">German (Deutsch)</option>
              <option value="ita">Italian (Italiano)</option>
              <option value="por">Portuguese (Português)</option>
              <option value="rus">Russian (Русский)</option>
              <option value="ara">Arabic (العربية)</option>
              <option value="jpn">Japanese (日本語)</option>
              <option value="chi_sim">Chinese Simplified (简体中文)</option>
            </select>
          </div>

          {/* Target Output Format Cards */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
              Output Format
            </label>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'text', label: 'Plain Text', desc: '.txt', icon: FileText },
                { id: 'markdown', label: 'Markdown', desc: '.md', icon: ScanText },
                { id: 'docx', label: 'Word DOCX', desc: '.docx', icon: FileType },
                { id: 'searchable_pdf', label: 'Searchable PDF', desc: '.pdf', icon: FileCheck2 },
              ].map((fmt) => {
                const Icon = fmt.icon;
                const isSelected = outputFormat === fmt.id;
                return (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => handleFormatChange(fmt.id as OCROutputFormat)}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${isSelected
                      ? 'border-brand-600 border-red-600 bg-brand-50/70 dark:bg-brand-950/40 text-brand-700 dark:text-brand-300 ring-2 ring-brand-500/20 font-bold shadow-sm'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 hover:border-slate-300 dark:hover:border-slate-600 text-slate-700 dark:text-slate-300'
                      }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <Icon className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                      {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />}
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">{fmt.label}</div>
                      <div className="text-[10px] text-slate-400 dark:text-slate-500 font-mono">{fmt.desc}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Adaptive Contrast Boost Checkbox */}
          <label className="flex items-center gap-3 cursor-pointer text-xs font-medium text-slate-700 dark:text-slate-300 pt-1">
            <input
              type="checkbox"
              checked={contrastBoost}
              onChange={(e) => setContrastBoost(e.target.checked)}
              className="w-5 h-5 min-w-[20px] min-h-[20px] shrink-0 rounded-md border-slate-300 text-brand-600 focus:ring-brand-500 accent-brand-600 cursor-pointer"
            />
            <span>Adaptive contrast boost and noise suppression for scanned pages</span>
          </label>

          {/* Custom Output Filename */}
          <div className="pt-2">
            <CustomOutputNameField
              value={customFilename}
              onChange={setCustomFilename}
              extension={targetExtension}
              defaultName={defaultOutputName}
              placeholder={defaultOutputName}
              onResetDefault={() => setCustomFilename(defaultOutputName)}
            />
          </div>

          {/* Primary Action Button */}
          <div className="pt-2">
            <button
              type="button"
              disabled={isProcessing}
              onClick={handleProcessOCR}
              className={`w-full py-3.5 px-6 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 shadow-lg transition-all duration-200 cursor-pointer ${isProcessing
                ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed shadow-none'
                : 'bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white shadow-brand-500/25 hover:shadow-brand-500/35 transform hover:scale-[1.01]'
                }`}
            >
              {isProcessing ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Recognizing text and reconstructing layout...</span>
                </>
              ) : (
                <>
                  <ScanText className="w-5 h-5" />
                  <span>Extract Text with OCR</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="pt-[66px] sm:pt-[72px] pb-4 sm:pb-6 px-3 sm:px-4 lg:px-8 relative z-10 text-slate-900 dark:text-slate-100 overflow-x-hidden">
      <SeoHead
        title={t('toolsCatalog.ocr-pdf.title', 'OCR PDF & Image to Text')}
        description={t(
          'toolsCatalog.ocr-pdf.desc',
          'Extract editable text, Markdown, Word DOCX, and searchable PDF from scanned documents and photos using Optical Character Recognition'
        )}
        canonicalPath="/tools/ocr"
      />

      <div className="max-w-7xl mx-auto space-y-2.5 sm:space-y-3">
        {/* ── 1. FAST-ACCESS TOP COMMAND BAR ────────────────────────────────────── */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <BackToToolsButton
              defaultCategory="pdf"
              fallbackUrl="/tools?category=pdf"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white text-xs sm:text-sm font-semibold transition-all shadow-2xs border border-slate-200/80 dark:border-slate-700/80 cursor-pointer"
            />
            <div className="h-4 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block" />
            <div className="hidden sm:flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <span className="font-bold text-slate-800 dark:text-slate-200">PDF Studio</span>
              <span>•</span>
              <span className="text-slate-400 dark:text-slate-500">Optical Character Recognition</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Keyboard shortcut hint */}
            <div className="hidden md:flex items-center gap-1.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-1 rounded-lg">
              <span>{t('common.shortcuts', 'Shortcuts:')}</span>
              <kbd className="bg-white dark:bg-slate-700 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-600 shadow-2xs font-semibold text-slate-700 dark:text-slate-200">
                Enter ↵
              </kbd>
              <span>{t('common.run', 'Run')}</span>
              <kbd className="bg-white dark:bg-slate-700 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-600 shadow-2xs font-semibold text-slate-700 dark:text-slate-200">
                Esc
              </kbd>
              <span>{t('common.reset', 'Reset')}</span>
            </div>

            {/* Engine Tier Badge */}
            <div
              className="flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold px-2.5 sm:px-3 py-1 rounded-full border shadow-2xs bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 border-brand-200 dark:border-brand-800 whitespace-nowrap shrink-0"
              id="tool-model-badge"
            >
              <ScanText className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400 shrink-0" />
              <span className="sm:hidden">OCR Engine • Neural</span>
              <span className="hidden sm:inline">ConvertX OCR Engine • Neural</span>
            </div>
          </div>
        </div>

        {/* ── 2. NON-INTRUSIVE SLIM GUEST BANNER ─────────────────────────────────── */}
        {!isAuthenticated && !hideGuestBanner && (
          <GuestModeBanner onDismiss={() => setHideGuestBanner(true)} />
        )}

        {/* ── 3. WORKBENCH: ToolDropZone (INITIAL STATE: IMAGE 1) OR LIVE STUDIO (POST-UPLOAD: IMAGE 3) ── */}
        {!file ? (
          <ToolDropZone
            title={t('toolsCatalog.ocr-pdf.title', 'OCR PDF & Image')}
            description={t(
              'toolsCatalog.ocr-pdf.desc',
              'Extract editable text, Markdown, Word DOCX, and searchable PDF from scanned documents.'
            )}
            icon={<ScanText className="w-6 h-6 text-brand-600 dark:text-brand-400" />}
            heading={t('common.dragDrop', 'Drag and drop your file here, or click to browse')}
            subtitle={t(
              'common.dropzoneHint',
              'or click anywhere on this canvas to browse files from your computer or device'
            )}
            buttonText={t('common.browseFiles', 'Browse Files')}
            acceptedFormats={['PDF', 'PNG', 'JPG', 'JPEG', 'TIFF', 'WEBP', 'BMP']}
            maxSizeMB={50}
            limitText="Max 50MB • Lossless Quality"
            engineName="Lossless 64-bit Engine"
            getRootProps={getRootProps}
            getInputProps={getInputProps}
            isDragActive={isDragActive}
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            {/* LEFT COLUMN: Clean Document / Image Stage (NO WASTED PLACEHOLDER SPACE) */}
            <div className="lg:col-span-7 xl:col-span-7 space-y-4">
              {/* Document Header Bar */}
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-brand-50 dark:bg-brand-950/60 border border-brand-200/80 dark:border-brand-900/60 text-brand-600 dark:text-brand-400 flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h4
                        className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate max-w-[190px] sm:max-w-xs md:max-w-sm"
                        title={file.name}
                      >
                        {file.name}
                      </h4>
                      <span className="text-[10px] font-bold font-mono px-2 py-0.5 rounded-md border uppercase shrink-0 bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 border-brand-200 dark:border-brand-800">
                        {file.name.split('.').pop()?.toUpperCase() || 'DOCUMENT'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                      <span>{formatFileSize(file.size)}</span>
                      <span>•</span>
                      <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                        <span>{t('common.ready', 'Ready')}</span>
                      </span>
                    </div>
                  </div>
                </div>

                {/* Fast Action Controls */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => replaceInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-colors shadow-2xs cursor-pointer"
                    title="Choose a different document"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                    <span>{t('common.changeFile', 'Change File')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={resetAll}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-red-50 dark:bg-red-950/60 hover:bg-red-100 dark:hover:bg-red-900/60 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900 transition-colors shadow-2xs cursor-pointer"
                    title="Remove file"
                    aria-label="Remove document"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{t('common.remove', 'Remove')}</span>
                  </button>
                </div>
              </div>

              {/* Clean Interactive Visual Document Preview (Full Height, No Wasted Placeholder Space) */}
              <div className="rounded-3xl bg-slate-950 border border-slate-800 p-2 sm:p-3 shadow-xl flex items-center justify-center min-h-[380px] sm:min-h-[460px] relative overflow-hidden">
                {/* Canvas Grid Background */}
                <div
                  className="absolute inset-0 opacity-15 pointer-events-none"
                  style={{
                    backgroundImage: 'radial-gradient(circle at 1px 1px, #60a5fa 1px, transparent 0)',
                    backgroundSize: '20px 20px',
                  }}
                />

                {file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf') ? (
                  <iframe
                    src={`${filePreviewUrl}#toolbar=0&navpanes=0`}
                    title={file.name}
                    className="w-full h-[400px] sm:h-[480px] rounded-2xl border-0 bg-white"
                  />
                ) : filePreviewUrl ? (
                  <img
                    src={filePreviewUrl}
                    alt={file.name}
                    className="max-h-[460px] max-w-full object-contain rounded-xl shadow-2xl border border-white/10"
                  />
                ) : (
                  <div className="text-center text-slate-400 py-12 relative z-10">
                    <FileText className="w-12 h-12 mx-auto mb-2 text-slate-500" />
                    <p className="text-xs font-mono">{file.name}</p>
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT COLUMN: Studio Console (Image 3) or Extracted Results Deck */}
            <div className="lg:col-span-5 xl:col-span-5 space-y-4">
              <div className="sticky top-24 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xl p-4 sm:p-5 space-y-3">
                {/* Tool Identity Header */}
                <div className="flex items-start gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-brand-50 to-indigo-50 dark:from-brand-950/60 dark:to-indigo-950/40 border border-brand-200/80 dark:border-brand-800/80 flex items-center justify-center text-brand-600 dark:text-brand-400 flex-shrink-0 shadow-2xs">
                    <ScanText className="w-6 h-6 text-brand-600 dark:text-brand-400" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight leading-tight">
                      {t('toolsCatalog.ocr-pdf.title', 'OCR PDF & Image')}
                    </h2>
                    <p className="text-slate-500 dark:text-slate-400 text-xs mt-1 leading-relaxed">
                      {t(
                        'toolsCatalog.ocr-pdf.desc',
                        'Extract editable text, Markdown, Word DOCX, and searchable PDF from scanned documents.'
                      )}
                    </p>
                  </div>
                </div>

                {/* Extra Fields (Image 3) or Results */}
                {extraFieldsNode}

                {/* Security Guarantee Footer */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500 font-mono">
                  <span className="flex items-center gap-1">
                    <Lock className="w-3 h-3 text-slate-400 dark:text-slate-500" />
                    <span>{t('toolDetails.ssl256', '256-bit SSL')}</span>
                  </span>
                  <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                    <ShieldCheck className="w-3 h-3 text-emerald-500 dark:text-emerald-400" />
                    <span>{t('toolDetails.zeroRetention', 'Zero-Retention')}</span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Hidden file input for file replacement via Change File button */}
      <input
        type="file"
        ref={replaceInputRef}
        className="hidden"
        accept=".pdf,.png,.jpg,.jpeg,.webp,.tiff,.bmp"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onDrop([e.target.files[0]]);
          }
        }}
      />
    </div>
  );
};

export default OCRTool;
