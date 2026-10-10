// DocuFlow AI — AISummarizerPage
import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { useDropzone } from 'react-dropzone';
import {
  Upload,
  Bot,
  Loader2,
  Sparkles,
  Copy,
  Check,
  Sliders,
  Info,
} from 'lucide-react';
import { useMutation } from '@tanstack/react-query';
import apiClient, { uploadWithProgress } from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { BackToToolsButton } from '@/components/BackToToolsButton';
import { ToolDropZone } from '@/tools/common/ToolDropZone';

export const AISummarizerPage: React.FC = () => {
  const [text, setText] = useState('');
  const [style, setStyle] = useState('detailed');
  const [result, setResult] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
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
    setSelectedFile(f);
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
    <div className="min-h-screen pt-20 pb-16 px-3 sm:px-4 lg:px-8 relative z-10 text-slate-900 overflow-x-hidden">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Navigation & Header Status */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200/80">
          <div className="flex items-center gap-3">
            <BackToToolsButton defaultCategory="ai" />
            <div className="h-5 w-px bg-slate-200 hidden sm:block" />
            <div className="flex items-center gap-2 text-xs font-mono text-slate-500">
              <span className="font-semibold text-slate-700">AI Document Summarizer</span>
              <span>•</span>
              <span className="text-slate-400">Intelligence Studio</span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs font-semibold px-3 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 shadow-2xs">
            <Sparkles className="w-3.5 h-3.5 text-blue-600" />
            <span>AI Neural Summarizer</span>
          </div>
        </div>

        {/* Guest Mode Banner */}
        {!isAuthenticated && (
          <div className="rounded-xl px-4 py-2.5 bg-gradient-to-r from-blue-50/90 via-indigo-50/70 to-slate-50 border border-blue-200/80 flex items-center justify-between gap-3 text-xs sm:text-sm text-slate-700 shadow-2xs">
            <div className="flex items-center gap-2 min-w-0">
              <Info className="w-4 h-4 text-blue-600 flex-shrink-0" />
              <p className="truncate">
                <span className="font-semibold text-slate-900">Guest Mode:</span> Files are processed privately.{' '}
                <Link to="/login" className="font-bold text-blue-600 hover:underline">Login</Link> or{' '}
                <Link to="/register" className="font-bold text-blue-600 hover:underline">Create Account</Link> to save to dashboard history.
              </p>
            </div>
          </div>
        )}

        {/* Horizontal 2-Column Studio Workbench */}
        {!result ? (
          <ToolDropZone
            title="AI Summarizer"
            description="Generate intelligent summaries of any document with key bullet points and insights."
            icon={<Bot className="w-7 h-7 text-blue-600" />}
            acceptedFormats={['pdf', 'txt', 'docx']}
            maxSizeMB={25}
            getRootProps={getRootProps}
            getInputProps={getInputProps}
            isDragActive={isDragActive}
            selectedFile={selectedFile}
            uploadedFileName={uploadingFileName || selectedFile?.name}
            uploadedFileSize={selectedFile?.size}
            isUploading={uploading}
            uploadStatusText="Summarizing Document with AI..."
            onClearFile={() => {
              setSelectedFile(null);
              setUploadingFileName(null);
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
                  {uploading ? (
                    <div className="flex items-center gap-2.5 p-3.5 bg-blue-50/80 border border-blue-200 rounded-xl text-xs text-blue-900 font-medium">
                      <Loader2 className="w-4 h-4 text-blue-600 animate-spin shrink-0" />
                      <span>Synthesizing document insights with selected parameters...</span>
                    </div>
                  ) : (
                    <>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                          Summary Style
                        </label>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { id: 'short', label: '⚡ Short' },
                        { id: 'detailed', label: '📖 Detailed' },
                        { id: 'bullets', label: '• Bullets' },
                        { id: 'key_points', label: '🎯 Key Points' },
                      ].map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          id={`summary-style-${s.id}`}
                          onClick={() => setStyle(s.id)}
                          className={`p-2.5 rounded-xl text-xs font-semibold text-center border transition-all cursor-pointer ${
                            style === s.id
                              ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Or Paste Text to Summarize
                    </label>
                    <textarea
                      id="summarize-text"
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      placeholder="Paste text, articles, or transcripts here (max 12,000 chars)..."
                      className="w-full bg-white border border-slate-200 rounded-xl p-3 text-xs text-slate-800 placeholder:text-slate-400 h-28 resize-none focus:outline-none focus:border-blue-500 shadow-inner"
                      maxLength={12000}
                    />
                    <div className="flex items-center justify-between mt-2">
                      <span className="text-[11px] text-slate-400 font-mono">
                        {text.length.toLocaleString()}/12,000 chars
                      </span>
                      {text.trim() && (
                        <button
                          type="button"
                          id="summarize-btn"
                          onClick={() => summarizeMutation.mutate()}
                          disabled={summarizeMutation.isPending}
                          className="btn-primary text-xs py-1.5 px-3.5 rounded-lg flex items-center gap-1.5 shadow-sm"
                        >
                          {summarizeMutation.isPending ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Summarizing...</span>
                            </>
                          ) : (
                            <>
                              <Sparkles className="w-3.5 h-3.5" />
                              <span>Summarize Text</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        }
          />
        ) : (
          /* Result Stage: 2-Column Responsive */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-3xl bg-white border border-slate-200/90 shadow-xl p-6 space-y-4">
                <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                    <Bot className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm">Source Document</h3>
                    <p className="text-xs text-slate-500 truncate">{uploadingFileName || 'Pasted Text'}</p>
                  </div>
                </div>
                <div className="space-y-2 text-xs text-slate-600">
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-400">Summary Style:</span>
                    <span className="font-semibold text-slate-800 uppercase font-mono">{style}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-400">Processing Engine:</span>
                    <span className="font-semibold text-blue-600">ConvertX AI Neural</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => { setSelectedFile(null); setUploadingFileName(null); setResult(null); setText(''); }}
                  className="btn-secondary w-full py-2.5 text-xs font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>Summarize Another Document</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-7">
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-3xl bg-white border border-slate-200/90 shadow-xl p-6 sm:p-7 space-y-4"
              >
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                      <Sparkles className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 text-sm">AI Executive Summary</h4>
                      <p className="text-[11px] text-slate-500">Key insights and distilled takeaways</p>
                    </div>
                  </div>
                  <button
                    onClick={handleCopy}
                    id="copy-summary-btn"
                    className="btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5 rounded-lg cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-500" />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                <div className="text-slate-800 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap bg-slate-50/80 p-5 rounded-2xl border border-slate-200/70 font-sans max-h-[500px] overflow-y-auto">
                  {result}
                </div>
              </motion.div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AISummarizerPage;
