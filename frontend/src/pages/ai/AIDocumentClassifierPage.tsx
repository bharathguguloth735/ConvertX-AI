// ConvertXAI — AIDocumentClassifierPage
import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { useDropzone } from 'react-dropzone';
import {
  Upload,
  Loader2,
  Download,
  Brain,
  Copy,
  Check,
  Sliders,
} from 'lucide-react';
import { uploadWithProgress, getUserFriendlyErrorMessage } from '@/api/client';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { BackToToolsButton } from '@/components/BackToToolsButton';
import { GuestModeBanner } from '@/tools/common/GuestModeBanner';
import { ToolDropZone } from '@/tools/common/ToolDropZone';
import { useAICredits } from '@/hooks/useAICredits';
import { AICreditTrackerBanner } from '@/components/ai/AICreditTracker';
import { AICreditGateModal } from '@/components/ai/AICreditGateModal';
import { useToolKeyboardAndPaste } from '@/hooks/useToolKeyboardAndPaste';

// ─── Document Classifier ─────────────────────────────────────────────────────

export const AIDocumentClassifierPage: React.FC = () => {
  const aiCredits = useAICredits({
    primaryProcess: 'classify',
    processLabel: 'Classify Doc',
  });
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState('');
  const [mode, setMode] = useState<'file' | 'text'>('file');
  const [result, setResult] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const classify = async (overrideFile?: File, overrideText?: string) => {
    const targetFile = overrideFile || file;
    const targetText = overrideText !== undefined ? overrideText : text;
    if ((mode === 'file' && !targetFile) || (mode === 'text' && !targetText.trim())) return;
    if (!aiCredits.ensureCanRun('classify', 'Classify Doc')) return;
    setLoading(true);
    try {
      const fd = new FormData();
      if (mode === 'file' && targetFile) {
        fd.append('file', targetFile);
      } else {
        fd.append('text', targetText.trim());
      }
      const { data } = await uploadWithProgress('/ai/classify', fd, () => {});
      setResult(data);
      aiCredits.syncCredits(data?.credits);
      toast.success('Document classified!');
    } catch (err: any) {
      if (!result && (mode === 'file' || overrideFile)) {
        setFile(null);
      }
      const msg = getUserFriendlyErrorMessage(err);
      aiCredits.handleAIError(err, msg);
    } finally {
      setLoading(false);
    }
  };

  const onDrop = (files: File[]) => {
    if (files[0]) {
      if (!aiCredits.ensureCanRun('classify', 'Classify Doc')) return;
      setFile(files[0]);
      setMode('file');
      classify(files[0]);
    }
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf'],
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
      'text/plain': ['.txt'],
      'image/png': ['.png'],
      'image/jpeg': ['.jpg', '.jpeg'],
    },
    maxFiles: 1,
    maxSize: 25 * 1024 * 1024,
  });

  useToolKeyboardAndPaste({
    acceptExtensions: ['pdf', 'docx', 'txt', 'png', 'jpg', 'jpeg'],
    multiple: false,
    onPasteFiles: onDrop,
    onPasteText: (pastedText) => {
      if (!loading && !result) {
        setMode('text');
        setText(pastedText);
        toast.success('Pasted text into Classifier! Press Ctrl+Enter to classify.');
      }
    },
    pasteToastLabel: 'Document Classifier',
    unsupportedPasteMessage: 'Please paste a PDF, DOCX, TXT, or image file.',
    onSubmit: () => classify(),
    canSubmit: Boolean(
      ((mode === 'file' && file) || (mode === 'text' && text.trim())) &&
        !loading &&
        !result &&
        !aiCredits.gateReason
    ),
    disabled: Boolean(aiCredits.gateReason),
  });

  const copyResult = () => {
    if (!result) return;
    navigator.clipboard.writeText(JSON.stringify(result, null, 2));
    setCopied(true);
    toast.success('Analysis copied!');
    setTimeout(() => setCopied(false), 2000);
  };

  const downloadJSON = () => {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'classification.json'; a.click();
    URL.revokeObjectURL(url);
  };

  const confidencePct = result ? Math.round((result.confidence as number) * 100) : 0;
  const confColor = confidencePct >= 90 ? '#22c55e' : confidencePct >= 75 ? '#f59e0b' : '#ef4444';

  return (
    <div className="pt-[62px] sm:pt-[64px] lg:pt-[70px] pb-4 sm:pb-6 px-3 sm:px-4 lg:px-8 relative z-10 text-slate-900 overflow-x-hidden">
      <div className="max-w-7xl mx-auto space-y-1.5 sm:space-y-2">
        {/* Navigation & Header Status */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <BackToToolsButton defaultCategory="ai" />
            <div className="hidden md:flex items-center gap-2 text-xs text-slate-500 font-medium whitespace-nowrap">
              <span className="font-bold text-slate-800">Document Classifier</span>
              <span className="text-slate-300">•</span>
              <span className="text-slate-500">Deep Semantic Taxonomy</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1.5 sm:gap-2 text-xs font-semibold px-2.5 sm:px-3 py-1 rounded-full bg-violet-50 text-violet-700 border border-violet-200 shadow-2xs whitespace-nowrap">
              <Brain className="w-3.5 h-3.5 text-violet-600 shrink-0" />
              <span>AI Neural Classifier</span>
            </div>
          </div>
        </div>

        <GuestModeBanner />

        {/* AI Credit Tracker Ticket */}
        <AICreditTrackerBanner
          isGuest={aiCredits.isGuest}
          planName={aiCredits.planName}
          isUnlimited={aiCredits.isUnlimited}
          creditsUsed={aiCredits.creditsUsed}
          creditsLimit={aiCredits.creditsLimit}
          creditsRemaining={aiCredits.creditsRemaining}
          primaryCost={aiCredits.primaryCost}
          processLabel={aiCredits.processLabel}
          freeCreditsOnSignup={aiCredits.freeCreditsOnSignup}
          guestTrial={aiCredits.guestTrial}
          onTriggerLoginGate={() =>
            aiCredits.setGateReason({
              kind: 'guest_login_required',
              message: 'Your 1-time free guest AI trial is complete. Log in or sign up free to claim 20 AI Credits.',
              freeCreditsOnSignup: 20,
            })
          }
        />

        {/* Horizontal 2-Column Studio Workbench */}
        {!result ? (
          <ToolDropZone
            title="Document Classifier"
            description="Instantly identify document type, category, keywords, and get smart tool recommendations."
            icon={<Brain className="w-7 h-7 text-violet-600" />}
            acceptedFormats={['pdf', 'docx', 'txt', 'png', 'jpg']}
            maxSizeMB={25}
            getRootProps={getRootProps}
            getInputProps={getInputProps}
            isDragActive={isDragActive}
            selectedFile={file}
            uploadedFileName={file?.name}
            uploadedFileSize={file?.size}
            isUploading={loading}
            uploadStatusText="Classifying Document with AI..."
            onClearFile={() => {
              setFile(null);
              setResult(null);
              setText('');
            }}
            extraFieldsNode={
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700 uppercase tracking-wider">
                  <span className="flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-brand-600" />
                    <span>Parameters & Options</span>
                  </span>
                </div>

                <div className="rounded-2xl p-4 bg-slate-50/70 border border-slate-200/80 space-y-4">
                  {loading ? (
                    <div className="flex flex-col items-center justify-center p-6 text-center space-y-3 bg-white rounded-xl border border-violet-100 shadow-2xs">
                      <Loader2 className="w-8 h-8 text-violet-600 animate-spin" />
                      <div>
                        <p className="font-bold text-slate-900 text-sm">Classifying Document with AI...</p>
                        <p className="text-xs text-slate-500 mt-0.5">Detecting taxonomy category, keywords & entities</p>
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* Mode Switcher */}
                      <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                          Input Method
                        </label>
                        <div className="flex gap-2 p-1 bg-white border border-slate-200 rounded-xl shadow-inner">
                          {(['file', 'text'] as const).map((m) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => setMode(m)}
                              className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                mode === m ? 'bg-violet-600 text-white shadow-xs' : 'text-slate-500 hover:text-slate-800'
                              }`}
                            >
                              {m === 'file' ? '📁 File Upload' : '✏️ Paste Text'}
                            </button>
                          ))}
                        </div>
                      </div>

                      {mode === 'text' ? (
                        <div>
                          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                            Paste Text to Classify
                          </label>
                          <textarea
                            value={text}
                            onChange={(e) => setText(e.target.value)}
                            placeholder="Paste contract excerpts, resumes, or financial reports here..."
                            rows={4}
                            className="w-full bg-white border border-slate-200 rounded-xl p-3 text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-violet-500 shadow-inner resize-none transition-colors"
                          />
                          {text.trim() && (
                            <button
                              type="button"
                              onClick={() => classify()}
                              disabled={loading}
                              className="mt-2 btn-primary w-full text-xs py-2 rounded-xl flex items-center justify-center gap-1.5 shadow-sm font-bold cursor-pointer"
                            >
                              <span>Classify Pasted Text</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        <div>
                          {file ? (
                            <div className="p-3 bg-white border border-violet-200 rounded-xl flex items-center justify-between">
                              <div className="min-w-0 pr-2">
                                <p className="font-bold text-slate-900 text-xs truncate">{file.name}</p>
                                <p className="text-[10px] text-slate-400">{(file.size / 1024).toFixed(0)} KB</p>
                              </div>
                              <button
                                type="button"
                                onClick={() => classify()}
                                disabled={loading}
                                className="btn-primary text-xs py-1.5 px-3 rounded-lg shrink-0 font-bold"
                              >
                                Classify Now
                              </button>
                            </div>
                          ) : (
                            <p className="text-xs text-slate-500 bg-white p-3 rounded-xl border border-slate-200 leading-relaxed">
                              Drop your document on the left canvas to trigger automatic neural classification.
                            </p>
                          )}
                        </div>
                      )}

                      <div className="pt-2 border-t border-slate-200 text-xs text-slate-500 space-y-1.5">
                        <div className="flex justify-between">
                          <span className="text-slate-400">Taxonomy Categories:</span>
                          <span className="font-semibold text-violet-700">12+ Document Classes</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Next Action:</span>
                          <span className="font-semibold text-slate-800">Smart Tool Recommendation</span>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            }
          />
        ) : (
          /* Result Stage: 2-Column Responsive Studio */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
            {/* Left Column: Category, Confidence & Metrics */}
            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-3xl bg-white border border-slate-200/90 shadow-xl p-4 sm:p-5 space-y-3.5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-[11px] text-slate-400 font-bold uppercase tracking-wider mb-1">Identified Document Type</p>
                    <p className="text-xl sm:text-2xl font-black text-slate-900">{result.document_type as string}</p>
                    <span className="inline-block mt-1.5 text-xs font-bold px-3 py-1 rounded-full bg-violet-50 text-violet-700 border border-violet-200 shadow-2xs">
                      {result.category as string}
                    </span>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[11px] text-slate-400 font-bold uppercase tracking-wider mb-1">Confidence</p>
                    <p className="text-2xl sm:text-3xl font-black" style={{ color: confColor }}>{confidencePct}%</p>
                  </div>
                </div>

                {/* Confidence Bar */}
                <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${confidencePct}%` }}
                    transition={{ duration: 0.7, ease: 'easeOut' }}
                    className="h-2.5 rounded-full"
                    style={{ backgroundColor: confColor }}
                  />
                </div>

                {/* Stats Row */}
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: 'Words', value: (result.word_count as number)?.toLocaleString() },
                    { label: 'Language', value: result.detected_language as string },
                    { label: 'Characters', value: (result.character_count as number)?.toLocaleString() },
                  ].map(({ label, value }) => (
                    <div key={label} className="bg-slate-50/80 rounded-xl p-2.5 text-center border border-slate-200 shadow-2xs">
                      <p className="text-slate-400 text-[10px] uppercase font-bold mb-0.5">{label}</p>
                      <p className="text-slate-900 font-bold text-xs truncate">{value}</p>
                    </div>
                  ))}
                </div>

                {/* Actions */}
                <div className="flex flex-col gap-2 pt-2 border-t border-slate-100">
                  <div className="grid grid-cols-2 gap-2 pt-2">
                    <button
                      type="button"
                      onClick={copyResult}
                      className="btn-secondary py-2.5 flex items-center justify-center gap-1.5 text-xs font-bold rounded-xl shadow-2xs cursor-pointer"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copied ? 'Copied' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={downloadJSON}
                      className="btn-primary py-2.5 flex items-center justify-center gap-1.5 text-xs font-bold rounded-xl shadow-sm cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> JSON
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setResult(null);
                      setFile(null);
                      setText('');
                    }}
                    className="btn-secondary w-full py-2.5 text-xs font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer mt-1"
                  >
                    <Upload className="w-4 h-4" />
                    <span>Classify Another Document</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Right Column: AI Summary & Keywords */}
            <div className="lg:col-span-7 space-y-4">
              {/* Summary */}
              <div className="rounded-3xl bg-white border border-slate-200/90 shadow-xl p-6 sm:p-7 space-y-3">
                <h4 className="font-bold text-slate-900 text-sm pb-2 border-b border-slate-100">
                  Document Content Summary
                </h4>
                <p className="text-slate-800 text-xs sm:text-sm leading-relaxed bg-slate-50/80 p-4 rounded-2xl border border-slate-200/80">
                  {result.summary as string}
                </p>
              </div>

              {/* Keywords */}
              {Array.isArray(result.keywords) && result.keywords.length > 0 && (
                <div className="rounded-3xl bg-white border border-slate-200/90 shadow-xl p-6 sm:p-7 space-y-3">
                  <h4 className="font-bold text-slate-900 text-sm pb-2 border-b border-slate-100">
                    Detected Keywords & Entities
                  </h4>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {(result.keywords as string[]).map((kw) => (
                      <span key={kw} className="text-xs px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 border border-slate-200 font-semibold shadow-2xs">
                        {kw}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Suggested Tool */}
              {result.suggested_tool && (() => {
                const resolveToolRoute = (rawRoute?: string): string => {
                  if (!rawRoute) return '/tools';
                  const r = rawRoute.toLowerCase();
                  if (r.includes('invoice') || r.includes('receipt') || r.includes('billing')) return '/tools/ai/invoice';
                  if (r.includes('resume') || r.includes('cv') || r.includes('candidate')) return '/tools/ai/resume';
                  if (r.includes('transcri') || r.includes('audio') || r.includes('speech')) return '/tools/transcribe';
                  if (r.includes('translat') || r.includes('language')) return '/tools/ai/translate';
                  if (r.includes('extract-text')) return '/tools/ai/analyzer';
                  if (r.includes('analyzer') || r.includes('analyser') || r.includes('clause') || r.includes('contract')) return '/tools/ai/analyzer';
                  if (r.includes('summariz')) return '/tools/ai/analyzer';
                  if (r.includes('image') || r.includes('photo') || r.includes('screenshot')) return '/tools/image/convert';
                  if (r.includes('compress')) return '/tools/pdf/compress';
                  if (r.includes('merge')) return '/tools/pdf/merge';
                  if (r.includes('split')) return '/tools/pdf/split';
                  if (rawRoute.startsWith('/tools/')) return rawRoute;
                  return '/tools/ai/analyzer';
                };

                const targetRoute = resolveToolRoute((result.suggested_tool as any).route);
                return (
                  <div className="bg-gradient-to-r from-violet-50 to-purple-50 border border-violet-200 rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
                    <div>
                      <p className="text-xs text-violet-700 font-bold mb-0.5">Recommended Workflow Action</p>
                      <p className="text-slate-900 font-black text-sm">{(result.suggested_tool as any).name || 'AI Assistant'}</p>
                    </div>
                    <Link
                      to={targetRoute}
                      className="btn-primary text-xs px-4 py-2.5 shadow-sm inline-flex items-center justify-center gap-1.5 rounded-xl font-bold"
                    >
                      {(result.suggested_tool as any).action || 'Open Recommended Tool'} →
                    </Link>
                  </div>
                );
              })()}
            </div>
          </div>
        )}
      </div>
      <AICreditGateModal reason={aiCredits.gateReason} onClose={aiCredits.clearGateReason} />
    </div>
  );
};

export default AIDocumentClassifierPage;
