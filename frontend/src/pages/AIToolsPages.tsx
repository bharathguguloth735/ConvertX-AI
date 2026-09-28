// DocuFlow AI — AI Tools Pages (Summarizer, Ask Document, Invoice AI)
import React, { useState, useRef } from 'react';
import { motion } from 'framer-motion';
import { useDropzone } from 'react-dropzone';
import {
  Upload,
  Send,
  Bot,
  Loader2,
  Download,
  Sparkles,
  Brain,
  AlertCircle,
  Copy,
  Check,
  FileSpreadsheet,
  Receipt,
  MessageSquare,
  Briefcase,
  GraduationCap,
  Award,
  Globe,
  Volume2,
  Languages,
  User,
  Mail,
  Phone,
  ArrowLeftRight,
  FileUp,
} from 'lucide-react';
import { useMutation } from '@tanstack/react-query';
import apiClient, { uploadWithProgress, getUserFriendlyErrorMessage } from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { BackToToolsButton } from '@/components/BackToToolsButton';

// ─── AI Summarizer ────────────────────────────────────────────────────────────

export const AISummarizerPage: React.FC = () => {
  const [text, setText] = useState('');
  const [style, setStyle] = useState('detailed');
  const [result, setResult] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadingFileName, setUploadingFileName] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const { isAuthenticated } = useAuthStore();

  const summarizeMutation = useMutation({
    mutationFn: async () => {
      const { data } = await apiClient.post('/ai/summarize', {
        text: text.slice(0, 12000),
        style,
      });
      return data;
    },
    onSuccess: (data) => {
      setResult(data.summary);
      toast.success('Summary generated!');
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.detail || 'Summarization failed. Please try again.';
      toast.error(msg);
    },
  });

  const onDrop = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setUploading(true);
    setUploadingFileName(f.name);
    try {
      const fd = new FormData();
      fd.append('file', f);
      fd.append('style', style);
      const { data } = await uploadWithProgress('/ai/summarize-file', fd, () => {});
      setResult(data.summary);
      toast.success('Document summarized!');
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err?.message || 'Failed to process file';
      toast.error(msg);
    } finally {
      setUploading(false);
      setUploadingFileName(null);
    }
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'application/pdf': ['.pdf'], 'text/plain': ['.txt'] },
    maxFiles: 1,
  });

  const handleCopy = () => {
    if (!result) return;
    navigator.clipboard.writeText(result);
    setCopied(true);
    toast.success('Summary copied to clipboard!');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="min-h-screen pt-24 pb-16 px-4 sm:px-6 relative">
      <div className="max-w-3xl mx-auto">
        {/* Navigation & Header Status */}
        <div className="flex items-center justify-between mb-8">
          <BackToToolsButton defaultCategory="ai" />
          <div className="flex items-center gap-2 text-xs font-semibold px-3 py-1.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
            <Sparkles className="w-3.5 h-3.5 text-blue-600" />
            <span>AI Neural Summarizer</span>
          </div>
        </div>

        {/* Hero Header */}
        <div className="text-center mb-8">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center mx-auto mb-4 shadow-sm">
            <Bot className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-slate-900 mb-2 tracking-tight">
            AI Document <span className="bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">Summarizer</span>
          </h1>
          <p className="text-slate-600 text-sm sm:text-base max-w-lg mx-auto font-medium">
            Extract high-value insights, key bullet points, and condensed summaries in seconds.
          </p>
        </div>

        {!isAuthenticated && (
          <div className="glass-card rounded-2xl p-4 mb-6 border border-amber-500/20 bg-amber-500/5 flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-amber-400 flex-shrink-0" />
            <p className="text-amber-300 text-sm">
              <Link to="/login" className="font-semibold underline hover:text-amber-200">Login</Link> to unlock higher character limits and save summaries to your dashboard.
            </p>
          </div>
        )}

        {/* Style Selector Pills */}
        <div className="flex items-center justify-center gap-2 mb-6 flex-wrap">
          {[
            { id: 'short', label: '⚡ Short' },
            { id: 'detailed', label: '📖 Detailed' },
            { id: 'bullets', label: '• Bullets' },
            { id: 'key_points', label: '🎯 Key Points' },
          ].map((s) => (
            <button
              key={s.id}
              id={`summary-style-${s.id}`}
              onClick={() => setStyle(s.id)}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                style === s.id
                  ? 'bg-blue-600 text-white shadow-md border border-blue-500 scale-105'
                  : 'bg-white/90 text-slate-700 hover:text-slate-900 border border-slate-200 hover:border-slate-300 shadow-xs'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        {/* Input Card Container */}
        <div className="glass-card rounded-2xl p-6 border border-slate-200/80 shadow-xl bg-white/95 backdrop-blur-xl space-y-6">
          {/* File upload zone */}
          <div
            {...getRootProps()}
            className={`upload-zone p-6 text-center cursor-pointer transition-all border-2 border-dashed rounded-xl ${
              isDragActive
                ? 'active border-blue-500 bg-blue-50/50'
                : 'border-slate-200 bg-slate-50/50 hover:bg-blue-50/20 hover:border-blue-300'
            }`}
            id="summarize-dropzone"
          >
            <input {...getInputProps()} />
            <div className="flex flex-col items-center gap-2 text-slate-500">
              {uploading ? (
                <div className="flex flex-col items-center gap-2 py-2">
                  <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
                  <span className="text-sm font-bold text-slate-900">
                    {uploadingFileName ? `Analyzing ${uploadingFileName}...` : 'Analyzing document with AI...'}
                  </span>
                  <span className="text-xs text-blue-600 font-semibold animate-pulse">
                    ⚡ Extracting insights & generating summary...
                  </span>
                </div>
              ) : (
                <>
                  <Upload className="w-6 h-6 text-blue-600" />
                  <span className="text-sm font-bold text-slate-900">
                    {isDragActive ? 'Drop file here' : 'Drop a PDF or TXT file to summarize directly'}
                  </span>
                  <span className="text-xs text-slate-500">Supports PDF, TXT (up to 25MB)</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs text-slate-400 font-semibold tracking-wider">
            <div className="h-px flex-1 bg-slate-200" />
            <span>OR PASTE TEXT</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          {/* Text input area */}
          <div className="bg-slate-50/80 rounded-xl p-4 border border-slate-200 focus-within:border-blue-500 focus-within:bg-white shadow-inner transition-colors">
            <textarea
              id="summarize-text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Paste your text, articles, or transcripts here to summarize... (max 12,000 chars)"
              className="w-full bg-transparent text-slate-900 text-sm resize-none outline-none placeholder:text-slate-400 h-40 leading-relaxed"
              maxLength={12000}
            />
            <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-200">
              <span className="text-slate-500 text-xs font-mono">
                {text.length.toLocaleString()} / 12,000 characters
              </span>
              <button
                id="summarize-btn"
                onClick={() => summarizeMutation.mutate()}
                disabled={!text.trim() || summarizeMutation.isPending}
                className="btn-primary flex items-center gap-2 text-sm py-2 px-5 shadow-sm"
              >
                {summarizeMutation.isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Analyzing...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Summarize Text</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Result Card */}
        {result && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-6 glass-card rounded-2xl p-6 border border-emerald-200 bg-emerald-50/40 shadow-xl backdrop-blur-xl"
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <Bot className="w-4 h-4" />
                </div>
                <div>
                  <span className="font-bold text-emerald-900 text-sm">AI Executive Summary</span>
                  <p className="text-[11px] text-emerald-700">Key insights extracted</p>
                </div>
              </div>
              <button
                onClick={handleCopy}
                className="btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5 shadow-xs"
                id="copy-summary-btn"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <div className="text-slate-800 text-sm leading-relaxed whitespace-pre-wrap bg-white p-4 rounded-xl border border-emerald-100 shadow-xs">
              {result}
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
};

// ─── Ask Your Document ─────────────────────────────────────────────────────────

export const AskDocumentPage: React.FC = () => {
  const [indexed, setIndexed] = useState(false);
  const [indexing, setIndexing] = useState(false);
  const [docId, setDocId] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<{ role: 'user' | 'assistant'; text: string }[]>([]);
  const [asking, setAsking] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const onDrop = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setIndexing(true);
    try {
      const fd = new FormData();
      fd.append('file', f);
      const { data } = await uploadWithProgress('/ai/index-document', fd, () => {});
      setDocId(data.document_id);
      setIndexed(true);
      setMessages([{ role: 'assistant', text: `Document "${f.name}" analyzed successfully! Ask me anything about it.` }]);
      toast.success('Document indexed!');
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err?.message || 'Failed to index document';
      toast.error(msg);
    } finally {
      setIndexing(false);
    }
  };

  const askQuestion = async () => {
    if (!question.trim() || !docId || asking) return;
    const q = question;
    setQuestion('');
    setMessages((prev) => [...prev, { role: 'user', text: q }]);
    setAsking(true);
    try {
      const { data } = await apiClient.post('/ai/ask-document', { document_id: docId, question: q });
      setMessages((prev) => [...prev, { role: 'assistant', text: data.answer }]);
      setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err?.message || 'Failed to get answer';
      toast.error(msg);
    } finally {
      setAsking(false);
    }
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'application/pdf': ['.pdf'], 'text/plain': ['.txt'] },
    maxFiles: 1,
  });

  return (
    <div className="min-h-screen pt-24 pb-16 px-4 sm:px-6 relative">
      <div className="max-w-3xl mx-auto">
        {/* Navigation & Header Status */}
        <div className="flex items-center justify-between mb-8">
          <BackToToolsButton defaultCategory="ai" />
          <div className="flex items-center gap-2 text-xs font-semibold px-3 py-1.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
            <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
            <span>Document Q&A</span>
          </div>
        </div>

        {/* Hero Header */}
        <div className="text-center mb-8">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center mx-auto mb-4 shadow-sm">
            <Brain className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-slate-900 mb-2 tracking-tight">
            Ask Your <span className="bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text text-transparent">Document</span>
          </h1>
          <p className="text-slate-600 text-sm sm:text-base max-w-lg mx-auto font-medium">
            Upload any PDF or document and have an interactive, intelligent Q&A chat.
          </p>
        </div>

        {!indexed ? (
          <div
            {...getRootProps()}
            className={`upload-zone p-16 text-center cursor-pointer glass-card border rounded-2xl bg-white/95 shadow-lg transition-all ${
              isDragActive ? 'active border-indigo-500 bg-indigo-50/50' : 'border-slate-200 hover:border-indigo-300'
            }`}
            id="ask-doc-dropzone"
          >
            <input {...getInputProps()} />
            {indexing ? (
              <div className="flex flex-col items-center gap-4">
                <Loader2 className="w-12 h-12 text-indigo-600 animate-spin" />
                <p className="text-slate-900 font-bold text-base">Processing your document with AI...</p>
                <p className="text-slate-500 text-sm">Building neural semantic index</p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3">
                <div className="w-16 h-16 rounded-2xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600 mb-2">
                  <Upload className="w-8 h-8" />
                </div>
                <p className="text-slate-900 font-bold text-lg">
                  {isDragActive ? 'Drop here!' : 'Upload your document'}
                </p>
                <p className="text-slate-500 text-sm">PDF or TXT files (max 50MB)</p>
              </div>
            )}
          </div>
        ) : (
          <div className="glass-card rounded-2xl overflow-hidden flex flex-col h-[600px] border border-slate-200 bg-white/95 shadow-xl backdrop-blur-xl">
            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {messages.map((msg, i) => (
                <div
                  key={i}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-800 border border-slate-200 shadow-xs'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              ))}
              {asking && (
                <div className="flex justify-start">
                  <div className="bg-slate-100 border border-slate-200 rounded-2xl px-4 py-3 text-sm text-slate-600 flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                    <span>Analyzing document...</span>
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Input Bar */}
            <div className="p-4 border-t border-slate-200 bg-slate-50/80 flex gap-3">
              <input
                id="doc-question-input"
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && askQuestion()}
                placeholder="Ask a question about this document..."
                className="flex-1 bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-indigo-500 shadow-xs"
              />
              <button
                id="doc-question-btn"
                onClick={askQuestion}
                disabled={!question.trim() || asking}
                className="btn-primary px-4 py-2.5 flex items-center justify-center shadow-sm"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// ─── Invoice AI ───────────────────────────────────────────────────────────────

export const InvoiceAIPage: React.FC = () => {
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const { isAuthenticated } = useAuthStore();

  const onDrop = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', f);
      const { data } = await uploadWithProgress('/ai/extract-invoice', fd, () => {});
      setResult(data);
      toast.success('Invoice data extracted!');
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err?.message || 'Failed to analyze invoice';
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  const saveToDashboard = async () => {
    if (!result || saving) return;
    setSaving(true);
    try {
      await apiClient.post('/invoices/save', result);
      toast.success('Saved to your Invoices dashboard!');
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err?.message || 'Failed to save invoice';
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const downloadJson = () => {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `invoice_extracted_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf'],
      'image/jpeg': ['.jpg', '.jpeg'],
      'image/png': ['.png'],
    },
    maxFiles: 1,
  });

  const extracted = (result as { extracted?: Record<string, unknown> })?.extracted;
  const validation = (result as {
    validation?: { flags: { type: string; message: string }[]; flag_count: number };
  })?.validation;
  const invoiceId = (result as { invoice_id?: string })?.invoice_id;

  return (
    <div className="min-h-screen pt-24 pb-16 px-4 sm:px-6 relative">
      <div className="max-w-4xl mx-auto">
        {/* Navigation & Header Status */}
        <div className="flex items-center justify-between mb-8">
          <BackToToolsButton defaultCategory="ai" />
          <div className="flex items-center gap-2 text-xs font-semibold px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
            <Receipt className="w-3.5 h-3.5 text-emerald-600" />
            <span>AI Invoice Extractor</span>
          </div>
        </div>

        {/* Hero Header */}
        <div className="text-center mb-8">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center mx-auto mb-4 shadow-sm">
            <Receipt className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-slate-900 mb-2 tracking-tight">
            AI <span className="bg-gradient-to-r from-emerald-600 to-teal-600 bg-clip-text text-transparent">Invoice Extractor</span>
          </h1>
          <p className="text-slate-600 text-sm sm:text-base max-w-lg mx-auto font-medium">
            Extract vendors, line items, totals, and tax breakdowns into structured JSON or Excel.
          </p>
        </div>

        {!result ? (
          <div
            {...getRootProps()}
            className={`upload-zone p-16 text-center cursor-pointer glass-card border rounded-2xl bg-white/95 shadow-lg transition-all ${
              isDragActive ? 'active border-emerald-500 bg-emerald-50/50' : 'border-slate-200 hover:border-emerald-300'
            }`}
            id="invoice-dropzone"
          >
            <input {...getInputProps()} />
            {uploading ? (
              <div className="flex flex-col items-center gap-4">
                <Loader2 className="w-12 h-12 text-emerald-600 animate-spin" />
                <p className="text-slate-900 font-bold text-base">Analyzing invoice with AI...</p>
                <p className="text-slate-500 text-sm">Extracting line items and financial metrics</p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3">
                <div className="w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 mb-2">
                  <Upload className="w-8 h-8" />
                </div>
                <p className="text-slate-900 font-bold text-lg">
                  {isDragActive ? 'Drop invoice here!' : 'Upload Invoice (PDF or Image)'}
                </p>
                <p className="text-slate-500 text-sm">Supports PDF, JPG, PNG (up to 25MB)</p>
              </div>
            )}
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
          >
            {/* Validation flags */}
            {validation && validation.flag_count > 0 && (
              <div className="glass-card rounded-2xl p-4 border border-amber-300 bg-amber-50/70 shadow-sm">
                <div className="flex items-center gap-2 mb-2">
                  <AlertCircle className="w-4 h-4 text-amber-600" />
                  <span className="font-semibold text-amber-900 text-sm">
                    {validation.flag_count} Discrepancies Flagged
                  </span>
                </div>
                <div className="space-y-1">
                  {validation.flags.map((f, i) => (
                    <p key={i} className="text-xs text-amber-800">
                      • {f.message}
                    </p>
                  ))}
                </div>
              </div>
            )}

            {/* Extracted fields */}
            {extracted && (
              <div className="glass-card rounded-2xl p-6 border border-slate-200/80 shadow-xl bg-white/95 backdrop-blur-xl">
                <div className="flex items-center justify-between mb-6 pb-4 border-b border-slate-200">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">Extracted Invoice Details</h2>
                    {invoiceId && (
                      <p className="text-xs text-slate-500 font-mono">Invoice #{invoiceId}</p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={downloadJson}
                      className="btn-secondary text-xs py-2 px-3 flex items-center gap-1.5 shadow-xs"
                    >
                      <Download className="w-3.5 h-3.5" /> JSON
                    </button>
                    {isAuthenticated && (
                      <button
                        onClick={saveToDashboard}
                        disabled={saving}
                        className="btn-primary text-xs py-2 px-3 flex items-center gap-1.5 shadow-sm"
                      >
                        {saving ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                        )}
                        Save
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-6">
                  {Object.entries(extracted)
                    .filter(([, v]) => typeof v !== 'object')
                    .map(([k, v]) => (
                      <div key={k} className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 shadow-xs">
                        <span className="text-[11px] text-slate-500 uppercase tracking-wider block font-semibold">
                          {k.replace(/_/g, ' ')}
                        </span>
                        <span className="text-sm font-bold text-slate-900 mt-1 block truncate">
                          {String(v)}
                        </span>
                      </div>
                    ))}
                </div>

                {/* Reset button */}
                <button
                  onClick={() => setResult(null)}
                  className="btn-ghost text-xs text-slate-500 hover:text-slate-900"
                >
                  ← Analyze another invoice
                </button>
              </div>
            )}
          </motion.div>
        )}
      </div>
    </div>
  );
};

// ─── AI Resume Analyzer ───────────────────────────────────────────────────────

export const ResumeAIPage: React.FC = () => {
  const [result, setResult] = useState<any>(null);
  const [uploading, setUploading] = useState(false);
  const [copied, setCopied] = useState(false);

  const onDrop = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', f);
      const { data } = await uploadWithProgress('/ai/analyze-resume', fd, () => {});
      setResult(data);
      toast.success('Resume analyzed successfully!');
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err?.message || 'Failed to analyze resume';
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf'],
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
      'text/plain': ['.txt'],
    },
    maxFiles: 1,
  });

  const extracted = result?.extracted || {};
  const skills: string[] = Array.isArray(extracted.skills) ? extracted.skills : [];
  const experience: any[] = Array.isArray(extracted.experience) ? extracted.experience : [];
  const education: any[] = Array.isArray(extracted.education) ? extracted.education : [];
  const strengths: string[] = Array.isArray(extracted.strengths) ? extracted.strengths : [];

  const handleCopy = () => {
    if (!result) return;
    navigator.clipboard.writeText(JSON.stringify(extracted, null, 2));
    setCopied(true);
    toast.success('Resume data copied to clipboard!');
    setTimeout(() => setCopied(false), 2000);
  };

  const downloadJson = () => {
    if (!result) return;
    const blob = new Blob([JSON.stringify(extracted, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `resume_analysis_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen pt-24 pb-16 px-4 sm:px-6 relative">
      <div className="max-w-4xl mx-auto">
        {/* Navigation & Header Status */}
        <div className="flex items-center justify-between mb-8">
          <BackToToolsButton defaultCategory="ai" />
          <div className="flex items-center gap-2 text-xs font-semibold px-3 py-1.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
            <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
            <span>AI Resume Intelligence</span>
          </div>
        </div>

        {/* Hero Header */}
        <div className="text-center mb-8">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center mx-auto mb-4 shadow-sm">
            <Briefcase className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-slate-900 mb-2 tracking-tight">
            AI <span className="bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text text-transparent">Resume Analyzer</span>
          </h1>
          <p className="text-slate-600 text-sm sm:text-base max-w-lg mx-auto font-medium">
            Extract candidate profiles, technical competencies, work history, and education automatically.
          </p>
        </div>

        {!result ? (
          <div
            {...getRootProps()}
            className={`upload-zone p-16 text-center cursor-pointer glass-card border rounded-2xl bg-white/95 shadow-lg transition-all ${
              isDragActive ? 'active border-indigo-500 bg-indigo-50/50' : 'border-slate-200 hover:border-indigo-300'
            }`}
            id="resume-dropzone"
          >
            <input {...getInputProps()} />
            {uploading ? (
              <div className="flex flex-col items-center gap-4">
                <Loader2 className="w-12 h-12 text-indigo-600 animate-spin" />
                <p className="text-slate-900 font-bold text-base">Parsing resume with DocuFlow AI...</p>
                <p className="text-slate-500 text-sm">Extracting skills, timeline, and candidate insights</p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3">
                <div className="w-16 h-16 rounded-2xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600 mb-2">
                  <Upload className="w-8 h-8" />
                </div>
                <p className="text-slate-900 font-bold text-lg">
                  {isDragActive ? 'Drop resume here!' : 'Upload Resume (PDF, DOCX, TXT)'}
                </p>
                <p className="text-slate-500 text-sm">Supports PDF, Word (.docx), and Plain Text</p>
              </div>
            )}
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
          >
            {/* Top Candidate Card */}
            <div className="glass-card rounded-2xl p-6 border border-slate-200/80 shadow-xl bg-white/95 backdrop-blur-xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white text-xl font-bold shadow-md">
                    <User className="w-7 h-7" />
                  </div>
                  <div>
                    <h2 className="text-xl font-black text-slate-900">
                      {extracted.candidate_name || 'Candidate Profile'}
                    </h2>
                    <div className="flex flex-wrap gap-4 text-xs text-slate-500 mt-1 font-medium">
                      {extracted.email && (
                        <span className="flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5 text-indigo-600" /> {extracted.email}
                        </span>
                      )}
                      {extracted.phone && (
                        <span className="flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-indigo-600" /> {extracted.phone}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={handleCopy}
                    className="btn-secondary text-xs py-2 px-3 flex items-center gap-1.5 shadow-xs"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button
                    onClick={downloadJson}
                    className="btn-primary text-xs py-2 px-3 flex items-center gap-1.5 shadow-sm"
                  >
                    <Download className="w-3.5 h-3.5" /> JSON
                  </button>
                </div>
              </div>

              {/* Summary */}
              {extracted.summary && (
                <div className="mt-6">
                  <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                    Executive Summary
                  </h3>
                  <p className="text-sm text-slate-800 leading-relaxed bg-slate-50 p-4 rounded-xl border border-slate-200 shadow-xs">
                    {extracted.summary}
                  </p>
                </div>
              )}

              {/* Skills */}
              {skills.length > 0 && (
                <div className="mt-6">
                  <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">
                    Identified Skills ({skills.length})
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {skills.map((s, idx) => (
                      <span
                        key={idx}
                        className="px-3 py-1 rounded-lg text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 shadow-xs"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Work Experience */}
              {experience.length > 0 && (
                <div className="mt-6">
                  <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">
                    Professional Experience
                  </h3>
                  <div className="space-y-3">
                    {experience.map((exp, idx) => (
                      <div
                        key={idx}
                        className="bg-slate-50 p-4 rounded-xl border border-slate-200 shadow-xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-900 text-sm">
                            {exp.role || exp.title || 'Role'}
                          </span>
                          <span className="text-xs text-indigo-600 font-mono font-medium">
                            {exp.duration || exp.dates || ''}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 font-medium">{exp.company}</p>
                        {(exp.highlights || exp.description) && (
                          <p className="text-xs text-slate-700 leading-relaxed pt-1">
                            {exp.highlights || exp.description}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Education */}
              {education.length > 0 && (
                <div className="mt-6">
                  <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">
                    Education & Credentials
                  </h3>
                  <div className="grid sm:grid-cols-2 gap-3">
                    {education.map((edu, idx) => (
                      <div
                        key={idx}
                        className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 shadow-xs flex items-start gap-3"
                      >
                        <GraduationCap className="w-5 h-5 text-indigo-600 flex-shrink-0 mt-0.5" />
                        <div>
                          <p className="font-semibold text-slate-900 text-xs">{edu.degree}</p>
                          <p className="text-xs text-slate-600">{edu.institution}</p>
                          {edu.year && <p className="text-[11px] text-slate-500">{edu.year}</p>}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Strengths */}
              {strengths.length > 0 && (
                <div className="mt-6">
                  <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                    Key Strengths
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {strengths.map((st, idx) => (
                      <span
                        key={idx}
                        className="flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-xs"
                      >
                        <Award className="w-3.5 h-3.5 text-emerald-600" />
                        {st}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Reset */}
              <div className="mt-8 pt-4 border-t border-slate-200">
                <button
                  onClick={() => setResult(null)}
                  className="btn-ghost text-xs text-slate-500 hover:text-slate-900"
                >
                  ← Analyze another resume
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
};

// ─── AI Translator ────────────────────────────────────────────────────────────

const SUPPORTED_LANGUAGES = [
  { code: 'Spanish', label: 'Spanish (Español)', flag: '🇪🇸' },
  { code: 'French', label: 'French (Français)', flag: '🇫🇷' },
  { code: 'English', label: 'English', flag: '🇺🇸' },
  { code: 'German', label: 'German (Deutsch)', flag: '🇩🇪' },
  { code: 'Italian', label: 'Italian (Italiano)', flag: '🇮🇹' },
  { code: 'Portuguese', label: 'Portuguese (Português)', flag: '🇵🇹' },
  { code: 'Hindi', label: 'Hindi (हिन्दी)', flag: '🇮🇳' },
  { code: 'Telugu', label: 'Telugu (తెలుగు)', flag: '🇮🇳' },
  { code: 'Tamil', label: 'Tamil (தமிழ்)', flag: '🇮🇳' },
  { code: 'Kannada', label: 'Kannada (ಕನ್ನಡ)', flag: '🇮🇳' },
  { code: 'Malayalam', label: 'Malayalam (മലയാളം)', flag: '🇮🇳' },
  { code: 'Japanese', label: 'Japanese (日本語)', flag: '🇯🇵' },
  { code: 'Chinese', label: 'Chinese (Simplified)', flag: '🇨🇳' },
  { code: 'Arabic', label: 'Arabic (العربية)', flag: '🇸🇦' },
  { code: 'Russian', label: 'Russian (Русский)', flag: '🇷🇺' },
];

const POPULAR_LANGUAGES = ['Spanish', 'French', 'English', 'German', 'Hindi', 'Italian'];

const VOICE_LANG_MAP: Record<string, string> = {
  Spanish: 'es-ES',
  French: 'fr-FR',
  German: 'de-DE',
  Italian: 'it-IT',
  Portuguese: 'pt-PT',
  Hindi: 'hi-IN',
  Telugu: 'te-IN',
  Tamil: 'ta-IN',
  Kannada: 'kn-IN',
  Malayalam: 'ml-IN',
  Japanese: 'ja-JP',
  Chinese: 'zh-CN',
  Arabic: 'ar-SA',
  Russian: 'ru-RU',
  English: 'en-US',
};

const SAMPLE_TEXTS = [
  {
    label: '🇪🇸 English → Spanish',
    text: 'Hello, welcome to DocuFlow AI! We provide intelligent document conversion and multilingual translation.',
    target: 'Spanish',
    source: 'English',
  },
  {
    label: '🇫🇷 English → French',
    text: 'Good morning! Please let me know if you need any assistance with this translation.',
    target: 'French',
    source: 'English',
  },
  {
    label: '🇪🇸 Spanish → English',
    text: 'Hola, ¿cómo estás hoy? Necesito traducir este archivo para nuestra reunión.',
    target: 'English',
    source: 'Spanish',
  },
  {
    label: '🇫🇷 French → Spanish',
    text: 'Bonjour mon ami, j\'aimerais collaborer avec vous sur ce projet important.',
    target: 'Spanish',
    source: 'French',
  },
];

export const AITranslatorPage: React.FC = () => {
  const [text, setText] = useState('');
  const [targetLang, setTargetLang] = useState('Spanish');
  const [sourceLang, setSourceLang] = useState('auto');
  const [result, setResult] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const executeTranslation = async (txt: string, tgt: string, src: string) => {
    if (!txt.trim()) return;
    setTranslating(true);
    try {
      const { data } = await apiClient.post('/ai/translate', {
        text: txt.slice(0, 10000),
        target_language: tgt,
        source_language: src,
      });
      setResult(data.translated_text);
      toast.success(`Translated into ${tgt}!`);
    } catch (err: any) {
      const msg = err?.response?.data?.detail || getUserFriendlyErrorMessage(err);
      toast.error(typeof msg === 'string' ? msg : 'Translation failed');
    } finally {
      setTranslating(false);
    }
  };

  const handleTranslate = () => {
    executeTranslation(text, targetLang, sourceLang);
  };

  const handleSwap = () => {
    const newTarget = sourceLang === 'auto' ? 'English' : sourceLang;
    const newSource = targetLang;
    setSourceLang(newSource);
    setTargetLang(newTarget);
    if (result) {
      const prevResult = result;
      setText(prevResult);
      setResult(text);
      executeTranslation(prevResult, newTarget, newSource);
    }
  };

  const handleSelectSample = (sample: typeof SAMPLE_TEXTS[0]) => {
    setText(sample.text);
    setTargetLang(sample.target);
    setSourceLang(sample.source);
    executeTranslation(sample.text, sample.target, sample.source);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingDoc(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('target_language', targetLang);
      fd.append('source_language', sourceLang);
      const { data } = await uploadWithProgress('/ai/translate-file', fd, () => {});
      setText(data.original_text || '');
      setResult(data.translated_text || '');
      toast.success(`Translated ${data.filename} into ${targetLang}!`);
    } catch (err: any) {
      const msg = err?.response?.data?.detail || getUserFriendlyErrorMessage(err);
      toast.error(typeof msg === 'string' ? msg : 'Document translation failed');
    } finally {
      setUploadingDoc(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleCopy = () => {
    if (!result) return;
    navigator.clipboard.writeText(result);
    setCopied(true);
    toast.success('Translation copied to clipboard!');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSpeak = () => {
    if (!result || typeof window === 'undefined' || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(result);
    utterance.lang = VOICE_LANG_MAP[targetLang] || 'en-US';
    window.speechSynthesis.speak(utterance);
    toast.success(`Playing ${targetLang} audio...`);
  };

  const downloadTxt = () => {
    if (!result) return;
    const blob = new Blob([result], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `translated_${targetLang.toLowerCase()}_${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen pt-24 pb-16 px-4 sm:px-6 relative">
      <div className="max-w-4xl mx-auto">
        {/* Navigation & Header Status */}
        <div className="flex items-center justify-between mb-8">
          <BackToToolsButton defaultCategory="ai" />
          <div className="flex items-center gap-2 text-xs font-semibold px-3 py-1.5 rounded-full bg-cyan-50 text-cyan-700 border border-cyan-200">
            <Globe className="w-3.5 h-3.5 text-cyan-600" />
            <span>AI Multilingual Engine</span>
          </div>
        </div>

        {/* Hero Header */}
        <div className="text-center mb-8">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center mx-auto mb-4 shadow-sm">
            <Languages className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-slate-900 mb-2 tracking-tight">
            AI <span className="bg-gradient-to-r from-cyan-600 to-blue-600 bg-clip-text text-transparent">Document & Text Translator</span>
          </h1>
          <p className="text-slate-600 text-sm sm:text-base max-w-lg mx-auto font-medium">
            Translate documents, sentences, and text between Spanish, French, English, and 12+ languages with AI fluency.
          </p>
        </div>

        {/* Quick Language Selection Pills */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-400 mr-1 uppercase">Quick Target:</span>
            {POPULAR_LANGUAGES.map((lang) => {
              const info = SUPPORTED_LANGUAGES.find((l) => l.code === lang);
              const isActive = targetLang === lang;
              return (
                <button
                  key={lang}
                  onClick={() => {
                    setTargetLang(lang);
                    if (text.trim()) executeTranslation(text, lang, sourceLang);
                  }}
                  className={`text-xs px-2.5 py-1 rounded-lg border transition-all flex items-center gap-1.5 ${
                    isActive
                      ? 'bg-cyan-50 border-cyan-400 text-cyan-800 font-bold shadow-xs'
                      : 'bg-white border-slate-200 text-slate-700 hover:text-slate-900 hover:border-slate-300 shadow-2xs'
                  }`}
                >
                  <span>{info?.flag}</span>
                  <span>{lang}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.txt,.docx"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingDoc}
              className="text-xs px-3 py-1.5 rounded-lg border border-cyan-300 bg-cyan-50 text-cyan-800 hover:bg-cyan-100 transition-all flex items-center gap-1.5 font-semibold shadow-xs"
            >
              {uploadingDoc ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-700" />
                  <span>Translating Doc...</span>
                </>
              ) : (
                <>
                  <FileUp className="w-3.5 h-3.5 text-cyan-700" />
                  <span>Upload Doc (PDF/TXT)</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Translation Card */}
        <div className="glass-card rounded-2xl p-6 border border-slate-200/80 shadow-xl bg-white/95 backdrop-blur-xl">
          {/* Controls Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">From:</span>
                <select
                  value={sourceLang}
                  onChange={(e) => setSourceLang(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-sm text-slate-900 font-medium focus:bg-white focus:outline-none focus:border-cyan-500 shadow-xs"
                >
                  <option value="auto" className="bg-white text-slate-900">Auto-Detect</option>
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code} className="bg-white text-slate-900">
                      {lang.flag} {lang.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Swap Languages Button */}
              <button
                onClick={handleSwap}
                title="Swap source and target languages"
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 border border-slate-200 transition-all shadow-xs active:scale-95"
              >
                <ArrowLeftRight className="w-4 h-4 text-cyan-600" />
              </button>

              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">To:</span>
                <select
                  value={targetLang}
                  onChange={(e) => setTargetLang(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-sm text-slate-900 font-medium focus:bg-white focus:outline-none focus:border-cyan-500 shadow-xs"
                >
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code} className="bg-white text-slate-900">
                      {lang.flag} {lang.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              onClick={handleTranslate}
              disabled={!text.trim() || translating}
              className="btn-primary flex items-center justify-center gap-2 text-sm py-2 px-5 shadow-sm"
            >
              {translating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Translating...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Translate Now</span>
                </>
              )}
            </button>
          </div>

          {/* Quick Example Phrases */}
          <div className="py-3 border-b border-slate-200 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Try Examples:</span>
            {SAMPLE_TEXTS.map((sample, idx) => (
              <button
                key={idx}
                onClick={() => handleSelectSample(sample)}
                className="text-xs bg-slate-100/90 hover:bg-slate-200 text-slate-700 hover:text-slate-900 px-2.5 py-1 rounded-lg border border-slate-200 transition-all text-left shadow-2xs font-medium"
              >
                {sample.label}
              </button>
            ))}
          </div>

          {/* Side by Side or Stacked Editor */}
          <div className="grid md:grid-cols-2 gap-4 mt-4">
            {/* Input Box */}
            <div className="bg-slate-50/80 rounded-xl p-4 border border-slate-200 flex flex-col justify-between h-80 focus-within:bg-white focus-within:border-cyan-500 shadow-inner transition-colors">
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Enter or paste text to translate... (e.g. contracts, articles, correspondence, greetings)"
                className="w-full bg-transparent text-slate-900 text-sm resize-none outline-none placeholder:text-slate-400 h-full leading-relaxed"
                maxLength={10000}
              />
              <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-slate-500 text-xs font-mono">
                <span>{text.length.toLocaleString()} / 10,000 characters</span>
                {text && (
                  <button
                    onClick={() => {
                      setText('');
                      setResult(null);
                    }}
                    className="text-xs text-slate-500 hover:text-slate-900 font-semibold"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {/* Output Box */}
            <div className="bg-slate-50/80 rounded-xl p-4 border border-slate-200 flex flex-col justify-between h-80 shadow-inner">
              <div className="h-full overflow-y-auto pr-1">
                {result ? (
                  <p className="text-slate-900 text-sm leading-relaxed whitespace-pre-wrap selection:bg-cyan-100 font-medium">
                    {result}
                  </p>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-slate-400 text-sm text-center px-4">
                    <Globe className="w-8 h-8 mb-2 opacity-40 text-cyan-600" />
                    <span className="font-medium text-slate-600">Translation output in {targetLang} will appear here</span>
                    <span className="text-xs text-slate-400 mt-1">Supports full paragraphs, documents, & natural idioms</span>
                  </div>
                )}
              </div>

              {result && (
                <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs text-cyan-800 font-bold">
                    <span>{SUPPORTED_LANGUAGES.find((l) => l.code === targetLang)?.flag}</span>
                    <span>{targetLang}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleSpeak}
                      title={`Read aloud in ${targetLang}`}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200 transition-colors"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={handleCopy}
                      className="btn-secondary text-xs py-1 px-2.5 flex items-center gap-1 shadow-2xs"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copied ? 'Copied' : 'Copy'}</span>
                    </button>
                    <button
                      onClick={downloadTxt}
                      className="btn-secondary text-xs py-1 px-2.5 flex items-center gap-1 shadow-2xs"
                    >
                      <Download className="w-3.5 h-3.5" /> TXT
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AISummarizerPage;

// ─── Document Classifier ─────────────────────────────────────────────────────

export const AIDocumentClassifierPage: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState('');
  const [mode, setMode] = useState<'file' | 'text'>('file');
  const [result, setResult] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const classify = async () => {
    if ((mode === 'file' && !file) || (mode === 'text' && !text.trim())) return;
    setLoading(true);
    try {
      const fd = new FormData();
      if (mode === 'file' && file) {
        fd.append('file', file);
      } else {
        fd.append('text', text.trim());
      }
      const { data } = await uploadWithProgress('/ai/classify', fd, () => {});
      setResult(data);
      toast.success('Document classified!');
    } catch (err: any) {
      const msg = getUserFriendlyErrorMessage(err);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const onDrop = (files: File[]) => {
    if (files[0]) { setFile(files[0]); setMode('file'); }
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
    <div className="min-h-screen pt-24 pb-16 px-4 sm:px-6 relative">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <BackToToolsButton defaultCategory="ai" />
          <div className="flex items-center gap-2 text-xs font-semibold px-3 py-1.5 rounded-full bg-violet-50 text-violet-700 border border-violet-200">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Document Classifier</span>
          </div>
        </div>

        <div className="text-center mb-8">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-violet-500 to-purple-700 flex items-center justify-center mx-auto mb-4 shadow-lg">
            <Brain className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-slate-900 mb-2 tracking-tight">
            Document <span className="bg-gradient-to-r from-violet-600 to-purple-600 bg-clip-text text-transparent">Classifier</span>
          </h1>
          <p className="text-slate-600 text-sm sm:text-base max-w-lg mx-auto font-medium">
            Instantly identify document type, category, keywords, and get smart tool recommendations.
          </p>
        </div>

        {/* Mode Tabs */}
        <div className="flex gap-2 p-1 bg-slate-100 rounded-xl mb-6">
          {(['file', 'text'] as const).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-all ${
                mode === m ? 'bg-white shadow text-violet-700' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              {m === 'file' ? '📁 Upload File' : '✏️ Paste Text'}
            </button>
          ))}
        </div>

        {mode === 'file' ? (
          <div
            {...getRootProps()}
            className={`upload-zone p-12 text-center cursor-pointer glass-card border rounded-2xl mb-4 bg-white/95 shadow-lg transition-all ${
              isDragActive ? 'active border-violet-500 bg-violet-50/50' : 'border-slate-200 hover:border-violet-300'
            }`}
            id="classifier-dropzone"
          >
            <input {...getInputProps()} />
            {file ? (
              <div className="flex flex-col items-center gap-2">
                <div className="w-12 h-12 rounded-xl bg-violet-50 border border-violet-200 flex items-center justify-center text-violet-600">
                  <FileUp className="w-6 h-6" />
                </div>
                <p className="text-slate-900 font-bold text-base">{file.name}</p>
                <p className="text-slate-500 text-xs">{(file.size / 1024).toFixed(0)} KB</p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3">
                <div className="w-14 h-14 rounded-2xl bg-violet-50 border border-violet-200 flex items-center justify-center text-violet-600">
                  <Upload className="w-7 h-7" />
                </div>
                <p className="text-slate-900 font-bold text-lg">{isDragActive ? 'Drop here!' : 'Drop your document here'}</p>
                <p className="text-slate-500 text-sm">PDF, DOCX, TXT, PNG, JPG — up to 25 MB</p>
              </div>
            )}
          </div>
        ) : (
          <textarea
            id="classify-text-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste document text here..."
            rows={8}
            className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:bg-white focus:border-violet-500 shadow-inner resize-none mb-4 transition-colors"
          />
        )}

        <button
          id="classify-btn"
          onClick={classify}
          disabled={loading || (mode === 'file' ? !file : !text.trim())}
          className="btn-primary w-full py-3 flex items-center justify-center gap-2 mb-8 shadow-sm"
        >
          {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Sparkles className="w-5 h-5" />}
          {loading ? 'Classifying…' : 'Classify Document'}
        </button>

        {result && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass-card rounded-2xl p-6 border border-slate-200/80 bg-white/95 shadow-xl space-y-5"
          >
            {/* Type & Confidence */}
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-slate-500 font-semibold uppercase tracking-wider mb-1">Document Type</p>
                <p className="text-2xl font-black text-slate-900">{result.document_type as string}</p>
                <span className="inline-block mt-1 text-xs font-bold px-2.5 py-1 rounded-full bg-violet-50 text-violet-700 border border-violet-200">
                  {result.category as string}
                </span>
              </div>
              <div className="text-right shrink-0">
                <p className="text-xs text-slate-500 font-semibold uppercase tracking-wider mb-2">Confidence</p>
                <p className="text-3xl font-black" style={{ color: confColor }}>{confidencePct}%</p>
              </div>
            </div>

            {/* Confidence Bar */}
            <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${confidencePct}%` }}
                transition={{ duration: 0.7, ease: 'easeOut' }}
                className="h-2 rounded-full"
                style={{ backgroundColor: confColor }}
              />
            </div>

            {/* Summary */}
            <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 shadow-xs">
              <p className="text-xs text-slate-500 font-semibold uppercase tracking-wider mb-1.5">AI Summary</p>
              <p className="text-slate-800 text-sm leading-relaxed">{result.summary as string}</p>
            </div>

            {/* Stats Row */}
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: 'Words', value: (result.word_count as number)?.toLocaleString() },
                { label: 'Language', value: result.detected_language as string },
                { label: 'Characters', value: (result.character_count as number)?.toLocaleString() },
              ].map(({ label, value }) => (
                <div key={label} className="bg-slate-50 rounded-xl p-3 text-center border border-slate-200 shadow-xs">
                  <p className="text-slate-500 text-xs mb-1 font-medium">{label}</p>
                  <p className="text-slate-900 font-bold text-sm">{value}</p>
                </div>
              ))}
            </div>

            {/* Keywords */}
            {Array.isArray(result.keywords) && result.keywords.length > 0 && (
              <div>
                <p className="text-xs text-slate-500 font-semibold uppercase tracking-wider mb-2">Keywords Detected</p>
                <div className="flex flex-wrap gap-2">
                  {(result.keywords as string[]).map((kw) => (
                    <span key={kw} className="text-xs px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200 font-medium">{kw}</span>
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
                if (r.includes('ocr') || r.includes('extract-text')) return '/tools/ocr';
                if (r.includes('analyzer') || r.includes('analyser') || r.includes('clause') || r.includes('contract')) return '/tools/ai/analyzer';
                if (r.includes('summariz')) return '/tools/ai/summarize';
                if (r.includes('image') || r.includes('photo') || r.includes('screenshot')) return '/tools/image/convert';
                if (r.includes('compress')) return '/tools/pdf/compress';
                if (r.includes('merge')) return '/tools/pdf/merge';
                if (r.includes('split')) return '/tools/pdf/split';
                if (rawRoute.startsWith('/tools/')) return rawRoute;
                return '/tools/ai/summarize';
              };

              const targetRoute = resolveToolRoute((result.suggested_tool as any).route);
              return (
                <div className="bg-gradient-to-r from-violet-50 to-purple-50 border border-violet-200 rounded-xl p-4 flex items-center justify-between shadow-xs">
                  <div>
                    <p className="text-xs text-violet-700 font-semibold mb-0.5">Recommended Next Step</p>
                    <p className="text-slate-900 font-bold">{(result.suggested_tool as any).name || 'AI Assistant'}</p>
                  </div>
                  <Link
                    to={targetRoute}
                    className="btn-primary text-xs px-4 py-2 shadow-xs inline-flex items-center gap-1.5"
                  >
                    {(result.suggested_tool as any).action || 'Open Tool'} →
                  </Link>
                </div>
              );
            })()}

            {/* Actions */}
            <div className="flex gap-3 pt-2">
              <button onClick={copyResult} className="flex-1 btn-secondary py-2 flex items-center justify-center gap-2 text-sm shadow-xs">
                {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copied!' : 'Copy Analysis'}
              </button>
              <button onClick={downloadJSON} className="flex-1 btn-secondary py-2 flex items-center justify-center gap-2 text-sm shadow-xs">
                <Download className="w-4 h-4" /> Download JSON
              </button>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
};

// ─── Audio Transcription ──────────────────────────────────────────────────────

export const AudioTranscriptionPage: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(false);
  const [lang, setLang] = useState('auto');
  const [copied, setCopied] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);

  const onDrop = (files: File[]) => {
    if (files[0]) {
      setFile(files[0]);
      setResult(null);
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      setAudioUrl(URL.createObjectURL(files[0]));
    }
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'audio/*': ['.mp3', '.wav', '.ogg', '.flac', '.aac', '.m4a'],
      'video/*': ['.mp4', '.mov', '.webm'],
    },
    maxFiles: 1,
    maxSize: 200 * 1024 * 1024,
  });

  const transcribe = async () => {
    if (!file) return;
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('language', lang);
      fd.append('timestamps', 'true');
      const { data } = await uploadWithProgress('/ai/transcribe', fd, () => {});
      setResult(data);
      toast.success('Transcription complete!');
    } catch (err: any) {
      toast.error(getUserFriendlyErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const copyText = () => {
    if (!result?.text) return;
    navigator.clipboard.writeText(result.text as string);
    setCopied(true);
    toast.success('Transcript copied!');
    setTimeout(() => setCopied(false), 2000);
  };

  const downloadAs = (ext: 'txt' | 'srt' | 'json') => {
    if (!result) return;
    const content =
      ext === 'txt' ? (result.text as string) :
      ext === 'srt' ? (result.srt as string) :
      JSON.stringify(result, null, 2);
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `transcript.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen pt-24 pb-16 px-4 sm:px-6 relative">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <BackToToolsButton defaultCategory="ai" />
          <div className="flex items-center gap-2 text-xs font-semibold px-3 py-1.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
            <Volume2 className="w-3.5 h-3.5" />
            <span>Audio Transcription</span>
          </div>
        </div>

        <div className="text-center mb-8">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-sky-500 to-blue-700 flex items-center justify-center mx-auto mb-4 shadow-lg">
            <Volume2 className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-slate-900 mb-2 tracking-tight">
            Audio <span className="bg-gradient-to-r from-sky-600 to-blue-600 bg-clip-text text-transparent">Transcription</span>
          </h1>
          <p className="text-slate-600 text-sm sm:text-base max-w-lg mx-auto font-medium">
            Convert speech from audio and video files to text with timestamps, SRT subtitles, and JSON export.
          </p>
        </div>

        {/* Dropzone */}
        <div
          {...getRootProps()}
          className={`upload-zone p-12 text-center cursor-pointer glass-card border rounded-2xl mb-4 bg-white/95 shadow-lg transition-all ${
            isDragActive ? 'active border-sky-500 bg-sky-50/50' : 'border-slate-200 hover:border-sky-300'
          }`}
          id="transcribe-dropzone"
        >
          <input {...getInputProps()} />
          {file ? (
            <div className="flex flex-col items-center gap-2">
              <div className="w-12 h-12 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-600">
                <Volume2 className="w-6 h-6" />
              </div>
              <p className="text-slate-900 font-bold text-base">{file.name}</p>
              <p className="text-slate-500 text-xs">{(file.size / (1024 * 1024)).toFixed(2)} MB</p>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3">
              <div className="w-14 h-14 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-600">
                <Upload className="w-7 h-7" />
              </div>
              <p className="text-slate-900 font-bold text-lg">{isDragActive ? 'Drop here!' : 'Drop audio or video file'}</p>
              <p className="text-slate-500 text-sm">MP3, WAV, MP4, M4A, MOV, OGG, AAC, WEBM — up to 200 MB</p>
            </div>
          )}
        </div>

        {/* Audio Preview */}
        {audioUrl && (
          <audio
            ref={audioRef}
            src={audioUrl}
            controls
            className="w-full rounded-xl mb-4 bg-slate-100 border border-slate-200"
          />
        )}

        {/* Language select */}
        <div className="flex gap-3 mb-4">
          <div className="flex-1">
            <label className="block text-xs text-slate-600 font-bold mb-1.5 uppercase tracking-wider">Language</label>
            <select
              id="transcribe-lang"
              value={lang}
              onChange={(e) => setLang(e.target.value)}
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-sm text-slate-900 font-medium outline-none focus:border-sky-500 shadow-xs"
            >
              <option value="auto">Auto Detect</option>
              <option value="en">English</option>
              <option value="hi">Hindi</option>
              <option value="es">Spanish</option>
              <option value="fr">French</option>
              <option value="de">German</option>
              <option value="ja">Japanese</option>
              <option value="zh">Chinese</option>
              <option value="ar">Arabic</option>
              <option value="te">Telugu</option>
              <option value="ta">Tamil</option>
            </select>
          </div>
        </div>

        <button
          id="transcribe-btn"
          onClick={transcribe}
          disabled={!file || loading}
          className="btn-primary w-full py-3 flex items-center justify-center gap-2 mb-8 shadow-sm"
        >
          {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Volume2 className="w-5 h-5" />}
          {loading ? 'Transcribing…' : 'Transcribe Audio'}
        </button>

        {result && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-5"
          >
            {/* Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Duration', value: result.duration_formatted as string },
                { label: 'Words', value: (result.word_count as number)?.toLocaleString() },
                { label: 'Language', value: (result.language as string)?.toUpperCase() },
                { label: 'Confidence', value: `${Math.round((result.confidence as number) * 100)}%` },
              ].map(({ label, value }) => (
                <div key={label} className="bg-slate-50 rounded-xl p-3 text-center border border-slate-200 shadow-xs">
                  <p className="text-slate-500 text-xs mb-1 font-medium">{label}</p>
                  <p className="text-slate-900 font-bold text-sm">{value}</p>
                </div>
              ))}
            </div>

            {/* Transcript segments */}
            <div className="glass-card rounded-2xl border border-slate-200/80 bg-white/95 shadow-xl overflow-hidden">
              <div className="p-4 border-b border-slate-200 flex items-center justify-between">
                <p className="text-slate-900 font-bold text-sm">Transcript</p>
                {result.note && (
                  <span className="text-xs text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full font-semibold">
                    {typeof result.note === 'string' && result.note.toLowerCase().includes('demo') ? 'Demo Mode' : 'Notice'}
                  </span>
                )}
              </div>
              <div className="p-4 max-h-80 overflow-y-auto space-y-3">
                {Array.isArray(result.segments) && result.segments.length > 0
                  ? (result.segments as any[]).map((seg: any) => (
                      <div key={seg.id} className="flex gap-3">
                        <span className="shrink-0 text-xs text-sky-700 font-mono bg-sky-50 border border-sky-200 px-2 py-1 rounded-lg font-semibold">
                          {String(Math.floor(seg.start / 60)).padStart(2, '0')}:{String(Math.floor(seg.start % 60)).padStart(2, '0')}
                          {' — '}
                          {String(Math.floor(seg.end / 60)).padStart(2, '0')}:{String(Math.floor(seg.end % 60)).padStart(2, '0')}
                        </span>
                        <p className="text-slate-800 text-sm leading-relaxed">{seg.text}</p>
                      </div>
                    ))
                  : (
                    <div className="py-6 px-4 text-center">
                      <p className="text-slate-600 text-sm leading-relaxed font-medium">{result.text as string}</p>
                    </div>
                  )
                }
              </div>
            </div>

            {/* Export Actions */}
            <div className="flex flex-wrap gap-3">
              <button onClick={copyText} className="flex-1 min-w-[120px] btn-secondary py-2.5 flex items-center justify-center gap-2 text-sm shadow-xs">
                {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copied!' : 'Copy Text'}
              </button>
              <button onClick={() => downloadAs('txt')} className="flex-1 min-w-[120px] btn-secondary py-2.5 flex items-center justify-center gap-2 text-sm shadow-xs">
                <Download className="w-4 h-4" /> TXT
              </button>
              <button onClick={() => downloadAs('srt')} className="flex-1 min-w-[120px] btn-secondary py-2.5 flex items-center justify-center gap-2 text-sm shadow-xs">
                <Download className="w-4 h-4" /> SRT
              </button>
              <button onClick={() => downloadAs('json')} className="flex-1 min-w-[120px] btn-secondary py-2.5 flex items-center justify-center gap-2 text-sm shadow-xs">
                <Download className="w-4 h-4" /> JSON
              </button>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
};
