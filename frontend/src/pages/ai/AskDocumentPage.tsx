// DocuFlow AI — AskDocumentPage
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
  Copy,
  Check,
  User,
  Sliders,
  Info,
  Mic,
  Trash2,
  Bookmark,
  MicOff,
  RefreshCw,
} from 'lucide-react';
import apiClient, { uploadWithProgress } from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { BackToToolsButton } from '@/components/BackToToolsButton';
import { ToolDropZone } from '@/tools/common/ToolDropZone';

// ─── Ask Your Document (Advanced AI Document Assistant) ─────────────────────────

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  sources?: { page?: number }[];
  isStreaming?: boolean;
  isError?: boolean;
  timestamp: string;
}

function renderInlineSpans(text: string, onPageClick?: (page: number) => void): React.ReactNode {
  const parts = text.split(/(\*\*.*?\*\*|`.*?`|\[(?:Page|p\.)\s*\d+\]|\((?:Page|p\.)\s*\d+\))/gi);
  return parts.map((part, i) => {
    if (!part) return null;

    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} className="font-bold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={i} className="bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded text-xs font-mono font-medium border border-indigo-100">
          {part.slice(1, -1)}
        </code>
      );
    }

    const pageMatch = part.match(/[\[\(](?:Page|p\.)\s*(\d+)[\]\)]/i);
    if (pageMatch) {
      const pageNum = parseInt(pageMatch[1], 10);
      return (
        <button
          key={i}
          type="button"
          onClick={() => (onPageClick ? onPageClick(pageNum) : toast(`Reference from Page ${pageNum}`, { icon: '📄' }))}
          className="inline-flex items-center gap-1 mx-1 px-2 py-0.5 rounded-md bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[11px] border border-indigo-200 transition-all shadow-2xs cursor-pointer select-none align-middle"
          title={`Referenced Page ${pageNum}`}
        >
          <Bookmark className="w-3 h-3 text-indigo-600" />
          <span>Page {pageNum}</span>
        </button>
      );
    }

    return part;
  });
}

const DocumentAssistantMarkdown: React.FC<{
  content: string;
  onPageClick?: (p: number) => void;
}> = ({ content, onPageClick }) => {
  const [copiedCodeIdx, setCopiedCodeIdx] = useState<number | null>(null);

  const handleCopyCode = (code: string, idx: number) => {
    navigator.clipboard.writeText(code);
    setCopiedCodeIdx(idx);
    toast.success('Code copied to clipboard');
    setTimeout(() => setCopiedCodeIdx(null), 2000);
  };

  const codeBlockRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  const segments: Array<{ type: 'text' | 'code'; value: string; lang?: string }> = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = codeBlockRegex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', value: content.slice(lastIndex, match.index) });
    }
    segments.push({ type: 'code', lang: match[1], value: match[2] });
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < content.length) {
    segments.push({ type: 'text', value: content.slice(lastIndex) });
  }

  const renderFormattedLine = (line: string, lineKey: string | number) => {
    const trimmed = line.trim();
    if (!trimmed) return <div key={lineKey} className="h-1.5" />;

    // Blockquote
    if (trimmed.startsWith('> ')) {
      return (
        <div
          key={lineKey}
          className="border-l-4 border-indigo-500 bg-indigo-50/70 pl-3.5 py-1.5 my-2 text-xs sm:text-sm text-slate-700 italic rounded-r-lg"
        >
          {renderInlineSpans(trimmed.slice(2), onPageClick)}
        </div>
      );
    }

    // Headings
    if (trimmed.startsWith('#### ')) {
      return (
        <h5 key={lineKey} className="font-bold text-slate-900 text-xs sm:text-sm mt-3 mb-1 tracking-tight">
          {renderInlineSpans(trimmed.replace(/^####\s+/, ''), onPageClick)}
        </h5>
      );
    }
    if (trimmed.startsWith('### ')) {
      return (
        <h4 key={lineKey} className="font-bold text-slate-900 text-sm sm:text-base mt-3.5 mb-1.5 tracking-tight border-b border-slate-100 pb-1">
          {renderInlineSpans(trimmed.replace(/^###\s+/, ''), onPageClick)}
        </h4>
      );
    }
    if (trimmed.startsWith('## ') || trimmed.startsWith('# ')) {
      return (
        <h3 key={lineKey} className="font-extrabold text-slate-900 text-base sm:text-lg mt-4 mb-2 tracking-tight">
          {renderInlineSpans(trimmed.replace(/^#+\s+/, ''), onPageClick)}
        </h3>
      );
    }

    // Bullet Points
    if (trimmed.startsWith('• ') || trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      const itemText = trimmed.replace(/^[•\-*]\s+/, '');
      return (
        <div key={lineKey} className="flex items-start gap-2.5 text-xs sm:text-sm pl-1 py-0.5 leading-relaxed">
          <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 mt-2 shrink-0 select-none shadow-xs" />
          <div className="flex-1 min-w-0">{renderInlineSpans(itemText, onPageClick)}</div>
        </div>
      );
    }

    // Numbered lists
    const numMatch = trimmed.match(/^(\d+)[\.\)]\s+(.*)/);
    if (numMatch) {
      return (
        <div key={lineKey} className="flex items-start gap-2.5 text-xs sm:text-sm pl-1 py-0.5 leading-relaxed">
          <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 font-bold text-[10px] shrink-0 select-none mt-0.5 shadow-2xs">
            {numMatch[1]}
          </span>
          <div className="flex-1 min-w-0">{renderInlineSpans(numMatch[2], onPageClick)}</div>
        </div>
      );
    }

    // Default paragraph
    return (
      <p key={lineKey} className="text-xs sm:text-sm leading-relaxed text-slate-800">
        {renderInlineSpans(trimmed, onPageClick)}
      </p>
    );
  };

  return (
    <div className="space-y-1.5">
      {segments.map((seg, sIdx) => {
        if (seg.type === 'code') {
          return (
            <div
              key={sIdx}
              className="my-3 rounded-xl overflow-hidden bg-slate-950 text-slate-100 text-xs font-mono border border-slate-800 shadow-md"
            >
              <div className="bg-slate-900/90 px-3.5 py-1.5 flex items-center justify-between text-[11px] text-slate-400 font-semibold border-b border-slate-800/80">
                <span className="uppercase tracking-wider font-mono text-[10px]">{seg.lang || 'code'}</span>
                <button
                  type="button"
                  onClick={() => handleCopyCode(seg.value, sIdx)}
                  className="flex items-center gap-1 text-[11px] text-slate-300 hover:text-white px-2 py-0.5 rounded bg-slate-800/60 hover:bg-slate-800 transition-colors"
                >
                  {copiedCodeIdx === sIdx ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedCodeIdx === sIdx ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <pre className="p-3.5 overflow-x-auto whitespace-pre leading-relaxed text-[12px] font-mono">
                <code>{seg.value}</code>
              </pre>
            </div>
          );
        }

        const lines = seg.value.split('\n');
        return (
          <div key={sIdx} className="space-y-1">
            {lines.map((line, lIdx) => renderFormattedLine(line, `${sIdx}-${lIdx}`))}
          </div>
        );
      })}
    </div>
  );
};

export const AskDocumentPage: React.FC = () => {
  const [indexed, setIndexed] = useState(false);
  const [indexing, setIndexing] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [docId, setDocId] = useState<string | null>(null);
  const [docName, setDocName] = useState<string | null>(null);
  const [docMeta, setDocMeta] = useState<{
    totalChunks?: number;
    totalPages?: number;
    fileSize?: number;
  } | null>(null);
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [asking, setAsking] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [sampleQuestions, setSampleQuestions] = useState<string[]>([
    'What is the core summary and purpose of this document?',
    'What are the critical dates, deadlines, or obligations?',
    'Identify any potential risks, liabilities, or penalties.',
    'Extract all key financial numbers and metrics.',
  ]);

  const { isAuthenticated } = useAuthStore();
  const chatEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const onDrop = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setSelectedFile(f);
    setIndexing(true);
    setDocName(f.name);
    try {
      const fd = new FormData();
      fd.append('file', f);
      const { data } = await uploadWithProgress('/ai/index-document', fd, () => {});
      setDocId(data.document_id);
      setIndexed(true);
      if (data.suggested_questions && data.suggested_questions.length > 0) {
        setSampleQuestions(data.suggested_questions);
      }
      setDocMeta({
        totalChunks: data.total_chunks || 1,
        totalPages: data.total_pages || 1,
        fileSize: f.size,
      });
      setMessages([
        {
          id: 'welcome-msg',
          role: 'assistant',
          text: `**Document Analyzed Successfully!** 📄\n\nI have fully indexed **"${f.name}"** into the neural vector engine. You can ask me any question about policies, clauses, dates, numbers, or specific terms, and I will extract exact answers with citations.\n\n*Choose a suggested question on the left or type your own question below.*`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
      toast.success('Document indexed & vector ready!');
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err?.message || 'Failed to index document';
      toast.error(msg);
    } finally {
      setIndexing(false);
    }
  };

  const askQuestion = async (customQ?: string) => {
    const q = (customQ || question).trim();
    if (!q || !docId || asking) return;
    setQuestion('');

    const userMsgId = `user-${Date.now()}`;
    const assistantMsgId = `asst-${Date.now()}`;

    const userMsg: ChatMessage = {
      id: userMsgId,
      role: 'user',
      text: q,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setAsking(true);

    // Prepare history payload for multi-turn conversational reasoning
    const historyPayload = messages.slice(-6).map((m) => ({
      role: m.role,
      content: m.text,
    }));

    try {
      // Add empty assistant placeholder for streaming animation
      setMessages((prev) => [
        ...prev,
        {
          id: assistantMsgId,
          role: 'assistant',
          text: '',
          isStreaming: true,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);

      const { data } = await apiClient.post('/ai/ask-document', {
        document_id: docId,
        question: q,
        history: historyPayload,
      });

      const fullAnswer = data.answer || 'No answer generated.';
      const sources = data.sources || [];

      // Animate word-by-word streaming effect for smooth executive experience
      const words = fullAnswer.split(' ');
      let accumulated = '';
      for (let i = 0; i < words.length; i++) {
        accumulated += (i === 0 ? '' : ' ') + words[i];
        const isLast = i === words.length - 1;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? { ...m, text: accumulated, sources, isStreaming: !isLast }
              : m
          )
        );
        if (words.length > 10 && i < 35) {
          await new Promise((r) => setTimeout(r, 12));
        } else if (words.length > 35 && i % 3 === 0) {
          await new Promise((r) => setTimeout(r, 6));
        }
      }

      setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err?.message || 'Failed to get answer';
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId
            ? {
                ...m,
                text: `⚠️ **Unable to complete response**\n\n${msg}\n\nPlease click below to retry your question.`,
                isStreaming: false,
                isError: true,
              }
            : m
        )
      );
      toast.error(msg);
    } finally {
      setAsking(false);
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  };

  const copyAnswer = (msgId: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedMsgId(msgId);
    toast.success('Answer copied to clipboard!');
    setTimeout(() => setCopiedMsgId(null), 2000);
  };

  const toggleVoiceInput = () => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast.error('Voice input is not supported in this browser. Please use Chrome or Edge.');
      return;
    }

    if (isListening) {
      setIsListening(false);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = 'en-US';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setIsListening(true);
        toast('Listening... Speak your question now', { icon: '🎙️' });
      };

      recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        if (transcript) {
          setQuestion(transcript);
          toast.success(`Captured: "${transcript}"`);
        }
      };

      recognition.onerror = () => {
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognition.start();
    } catch {
      setIsListening(false);
      toast.error('Could not start speech recognition');
    }
  };

  const exportChat = () => {
    if (messages.length === 0) {
      toast('No messages to export', { icon: 'ℹ️' });
      return;
    }
    const cleanDocName = (docName || 'Document').replace(/\.[^/.]+$/, '');
    const transcript = [
      `# DocuFlow AI — Document Intelligence Transcript`,
      `**Document:** ${docName || 'Document'}`,
      `**Exported Date:** ${new Date().toLocaleString()}`,
      `\n---\n`,
      ...messages.map((m) => {
        const header = m.role === 'user' ? `### 👤 User (${m.timestamp})` : `### 🤖 DocuFlow AI Assistant (${m.timestamp})`;
        const sourcesText =
          m.sources && m.sources.length > 0
            ? `\n\n*Referenced Pages: ${m.sources.map((s) => s.page).filter(Boolean).join(', ')}*`
            : '';
        return `${header}\n\n${m.text}${sourcesText}\n`;
      }),
    ].join('\n\n');

    const blob = new Blob([transcript], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${cleanDocName}_AI_Analysis.md`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Chat transcript exported as Markdown!');
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf'],
      'text/plain': ['.txt'],
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
    },
    maxFiles: 1,
  });

  return (
    <div className="min-h-screen pt-20 pb-16 px-3 sm:px-4 lg:px-8 relative z-10 text-slate-900 overflow-x-hidden">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Navigation & Header Status */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200/80">
          <div className="flex items-center gap-3">
            <BackToToolsButton defaultCategory="ai" />
            <div className="h-5 w-px bg-slate-200 hidden sm:block" />
            <div className="flex items-center gap-2 text-xs font-mono text-slate-500">
              <span className="font-semibold text-slate-700">Ask Your Document</span>
              <span>•</span>
              <span className="text-slate-400">Conversational Neural RAG</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Qwen 3.8 • Groq LPU Accelerated</span>
            </div>
          </div>
        </div>

        {/* Guest Mode Banner */}
        {!isAuthenticated && (
          <div className="rounded-xl px-4 py-2.5 bg-gradient-to-r from-indigo-50/90 via-purple-50/70 to-slate-50 border border-indigo-200/80 flex items-center justify-between gap-3 text-xs sm:text-sm text-slate-700 shadow-2xs">
            <div className="flex items-center gap-2 min-w-0">
              <Info className="w-4 h-4 text-indigo-600 flex-shrink-0" />
              <p className="truncate">
                <span className="font-semibold text-slate-900">Guest Mode:</span> Files are processed privately.{' '}
                <Link to="/login" className="font-bold text-indigo-600 hover:underline">Login</Link> or{' '}
                <Link to="/register" className="font-bold text-indigo-600 hover:underline">Create Account</Link> to save conversation history.
              </p>
            </div>
          </div>
        )}

        {/* Studio Workbench */}
        {!indexed ? (
          <ToolDropZone
            title="Ask Your Document"
            description="Upload any PDF, Word (.docx), or text document to index it and chat with an intelligent, grounded AI assistant."
            icon={<Brain className="w-7 h-7 text-indigo-600" />}
            acceptedFormats={['pdf', 'txt', 'docx']}
            maxSizeMB={50}
            getRootProps={getRootProps}
            getInputProps={getInputProps}
            isDragActive={isDragActive}
            selectedFile={selectedFile}
            uploadedFileName={docName || selectedFile?.name}
            uploadedFileSize={selectedFile?.size}
            isUploading={indexing}
            uploadStatusText="Building Neural Vector Index..."
            onClearFile={() => {
              setSelectedFile(null);
              setDocName(null);
              setIndexed(false);
              setDocId(null);
              setDocMeta(null);
              setMessages([]);
            }}
            extraFieldsNode={
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700 uppercase tracking-wider">
                  <span className="flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-brand-600" />
                    <span>Engine & Analysis Settings</span>
                  </span>
                </div>

                <div className="rounded-2xl p-4 bg-slate-50/70 border border-slate-200/80 space-y-4">
                  {indexing ? (
                    <div className="flex flex-col items-center justify-center p-6 text-center space-y-3 bg-white rounded-xl border border-indigo-100 shadow-2xs">
                      <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
                      <div>
                        <p className="font-bold text-slate-900 text-sm">Building Neural Vector Index...</p>
                        <p className="text-xs text-slate-500 mt-0.5">Parsing document pages & generating semantic embeddings</p>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                          Sample Questions You Can Ask
                        </label>
                        <div className="space-y-2">
                          {sampleQuestions.map((sq, idx) => (
                            <div
                              key={idx}
                              className="p-2.5 rounded-xl text-xs bg-white text-slate-700 border border-slate-200 shadow-2xs font-medium flex items-center gap-2"
                            >
                              <Sparkles className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                              <span className="line-clamp-1">{sq}</span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-200 text-xs text-slate-500 space-y-1.5">
                        <div className="flex justify-between">
                          <span className="text-slate-400">Search Engine:</span>
                          <span className="font-semibold text-slate-800">Hybrid Dense Vector + BM25 RAG</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Model:</span>
                          <span className="font-semibold text-indigo-600">Qwen 3.8 / Groq LPU</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Privacy Guarantee:</span>
                          <span className="font-semibold text-emerald-600">In-Memory Zero Retention</span>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            }
          />
        ) : (
          /* Active Chat Studio: 2-Column Responsive Layout */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            {/* Left Column: Document Metadata & Suggested Queries */}
            <div className="lg:col-span-4 space-y-4">
              <div className="rounded-3xl bg-white border border-slate-200/90 shadow-xl p-5 space-y-4">
                <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-50 to-purple-50 text-indigo-600 flex items-center justify-center border border-indigo-100/80 shadow-2xs">
                    <Brain className="w-5 h-5 text-indigo-600" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-bold text-slate-900 text-sm truncate" title={docName || 'Document'}>
                      {docName || 'Document'}
                    </h3>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      <span className="text-[11px] font-semibold text-emerald-600">Vector Index Ready</span>
                    </div>
                  </div>
                </div>

                {/* Document Metrics */}
                {docMeta && (
                  <div className="grid grid-cols-2 gap-2 p-2.5 rounded-2xl bg-slate-50 border border-slate-200/80 text-center">
                    <div className="p-1.5 rounded-xl bg-white border border-slate-100 shadow-2xs">
                      <p className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">Indexed Chunks</p>
                      <p className="text-xs font-bold text-slate-800 mt-0.5">{docMeta.totalChunks} Chunks</p>
                    </div>
                    <div className="p-1.5 rounded-xl bg-white border border-slate-100 shadow-2xs">
                      <p className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">Pages</p>
                      <p className="text-xs font-bold text-slate-800 mt-0.5">{docMeta.totalPages} Page{docMeta.totalPages !== 1 ? 's' : ''}</p>
                    </div>
                  </div>
                )}

                {/* Suggested Questions */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Suggested Questions
                    </span>
                    <span className="text-[10px] text-indigo-600 font-semibold bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-100">
                      Context-Aware
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {sampleQuestions.map((sq, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => askQuestion(sq)}
                        disabled={asking}
                        className="w-full text-left p-2.5 rounded-xl text-xs bg-slate-50/80 hover:bg-indigo-50 text-slate-700 hover:text-indigo-900 border border-slate-200/90 hover:border-indigo-200 transition-colors shadow-2xs font-medium flex items-start gap-2 cursor-pointer group disabled:opacity-50"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-indigo-500 shrink-0 mt-0.5 group-hover:scale-110 transition-transform" />
                        <span className="line-clamp-2 leading-relaxed">{sq}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Index Another Document */}
                <button
                  type="button"
                  onClick={() => {
                    setIndexed(false);
                    setDocId(null);
                    setDocName(null);
                    setDocMeta(null);
                    setMessages([]);
                  }}
                  className="btn-secondary w-full py-2.5 text-xs font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer mt-2"
                >
                  <Upload className="w-4 h-4 text-slate-600" />
                  <span>Index Another Document</span>
                </button>
              </div>
            </div>

            {/* Right Column: Advanced Interactive Chat Interface */}
            <div className="lg:col-span-8">
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-3xl bg-white border border-slate-200/90 shadow-xl overflow-hidden flex flex-col h-[660px]"
              >
                {/* Chat Header */}
                <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
                      <Bot className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-bold text-slate-900 text-sm">Document Assistant</h4>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                          Active & Grounded
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500">Ask questions grounded in the analyzed document</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={exportChat}
                      className="text-xs text-slate-600 hover:text-slate-900 font-semibold px-2.5 py-1 rounded-lg hover:bg-slate-200/60 transition-colors flex items-center gap-1 border border-slate-200 cursor-pointer"
                      title="Download chat transcript as Markdown"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Export</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMessages([
                          {
                            id: 'welcome-reset',
                            role: 'assistant',
                            text: `Chat cleared. Ask me anything about **"${docName || 'this document'}"**!`,
                            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                          },
                        ]);
                        toast('Chat cleared');
                      }}
                      className="text-xs text-slate-500 hover:text-rose-600 font-semibold px-2.5 py-1 rounded-lg hover:bg-rose-50 transition-colors flex items-center gap-1 cursor-pointer"
                      title="Clear chat history"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Clear</span>
                    </button>
                  </div>
                </div>

                {/* Messages Area */}
                <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-slate-50/40">
                  {messages.map((msg, i) => {
                    const isLastAssistant =
                      msg.role === 'assistant' && i === messages.length - 1 && !asking;

                    return (
                      <div
                        key={msg.id || i}
                        className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                      >
                        {/* Message Bubble Container */}
                        <div
                          className={`flex items-start gap-2.5 max-w-[92%] sm:max-w-[85%] ${
                            msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'
                          }`}
                        >
                          {/* Avatar */}
                          <div
                            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-xs font-bold mt-1 shadow-2xs ${
                              msg.role === 'user'
                                ? 'bg-indigo-600 text-white'
                                : 'bg-gradient-to-br from-indigo-500 to-purple-600 text-white'
                            }`}
                          >
                            {msg.role === 'user' ? (
                              <User className="w-3.5 h-3.5" />
                            ) : (
                              <Sparkles className="w-3.5 h-3.5" />
                            )}
                          </div>

                          {/* Bubble Content */}
                          <div
                            className={`rounded-2xl px-4 py-3 text-xs sm:text-sm leading-relaxed shadow-xs ${
                              msg.role === 'user'
                                ? 'bg-indigo-600 text-white rounded-tr-none'
                                : msg.isError
                                ? 'bg-rose-50 text-rose-900 border border-rose-200 rounded-tl-none'
                                : 'bg-white text-slate-800 border border-slate-200/90 rounded-tl-none'
                            }`}
                          >
                            {msg.role === 'user' ? (
                              <p className="whitespace-pre-wrap font-medium">{msg.text}</p>
                            ) : (
                              <div>
                                <DocumentAssistantMarkdown content={msg.text} />
                                {msg.isStreaming && (
                                  <span className="inline-block w-2 h-4 bg-indigo-600 animate-pulse ml-1 align-middle rounded-xs" />
                                )}

                                {/* Source Pages Pills */}
                                {msg.sources && msg.sources.length > 0 && !msg.isStreaming && (
                                  <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-1.5">
                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                                      Cited Pages:
                                    </span>
                                    {msg.sources.map((src, sIdx) =>
                                      src.page ? (
                                        <span
                                          key={sIdx}
                                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-semibold text-[11px] border border-indigo-200 shadow-2xs"
                                        >
                                          <Bookmark className="w-2.5 h-2.5 text-indigo-600" />
                                          Page {src.page}
                                        </span>
                                      ) : null
                                    )}
                                  </div>
                                )}

                                {/* Action Bar */}
                                {!msg.isStreaming && !msg.isError && (
                                  <div className="mt-2.5 pt-2 flex items-center justify-between text-[11px] text-slate-400 border-t border-slate-100">
                                    <span className="font-mono text-[10px]">{msg.timestamp}</span>
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => copyAnswer(msg.id, msg.text)}
                                        className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800 transition-colors cursor-pointer font-medium"
                                        title="Copy response"
                                      >
                                        {copiedMsgId === msg.id ? (
                                          <Check className="w-3 h-3 text-emerald-600" />
                                        ) : (
                                          <Copy className="w-3 h-3" />
                                        )}
                                        <span>{copiedMsgId === msg.id ? 'Copied' : 'Copy'}</span>
                                      </button>
                                    </div>
                                  </div>
                                )}

                                {/* Error Retry Button */}
                                {msg.isError && (
                                  <div className="mt-2">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const lastUser = [...messages].reverse().find((m) => m.role === 'user');
                                        if (lastUser) {
                                          askQuestion(lastUser.text);
                                        }
                                      }}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-2xs transition-colors cursor-pointer"
                                    >
                                      <RefreshCw className="w-3 h-3" />
                                      <span>Retry Question</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Quick Follow-Up Suggestion Chips for latest Assistant Message */}
                        {isLastAssistant && !msg.isError && (
                          <div className="mt-2.5 ml-9 flex flex-wrap gap-1.5">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider self-center mr-1">
                              Follow-up:
                            </span>
                            {[
                              'Summarize in 3 bullet points',
                              'What are the critical obligations?',
                              'Explain in simpler terms',
                            ].map((followUp, fIdx) => (
                              <button
                                key={fIdx}
                                type="button"
                                onClick={() => askQuestion(followUp)}
                                className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-white hover:bg-indigo-50 text-slate-600 hover:text-indigo-700 border border-slate-200 hover:border-indigo-300 shadow-2xs transition-all cursor-pointer"
                              >
                                {followUp}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Loading Thinking Indicator */}
                  {asking && (
                    <div className="flex items-start gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 text-white flex items-center justify-center text-xs font-bold mt-1 shadow-2xs">
                        <Sparkles className="w-3.5 h-3.5" />
                      </div>
                      <div className="bg-white border border-slate-200/90 rounded-2xl rounded-tl-none px-4 py-3 text-xs sm:text-sm text-slate-600 flex items-center gap-2.5 shadow-xs">
                        <Loader2 className="w-4 h-4 animate-spin text-indigo-600 shrink-0" />
                        <span className="font-medium">Searching document chunks and reasoning...</span>
                      </div>
                    </div>
                  )}

                  <div ref={chatEndRef} />
                </div>

                {/* Input Bar */}
                <div className="p-3.5 sm:p-4 border-t border-slate-200/90 bg-white">
                  <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-2xl p-1.5 focus-within:border-indigo-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-indigo-100 transition-all shadow-inner">
                    {/* Voice Input Button */}
                    <button
                      type="button"
                      onClick={toggleVoiceInput}
                      className={`p-2 rounded-xl transition-colors cursor-pointer shrink-0 ${
                        isListening
                          ? 'bg-rose-100 text-rose-700 animate-pulse'
                          : 'text-slate-400 hover:text-slate-700 hover:bg-slate-200/60'
                      }`}
                      title={isListening ? 'Listening... click to stop' : 'Click to speak question'}
                    >
                      {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                    </button>

                    <input
                      ref={inputRef}
                      id="doc-question-input"
                      type="text"
                      value={question}
                      onChange={(e) => setQuestion(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && askQuestion()}
                      placeholder="Ask a question about this document... (Press Enter to send)"
                      className="flex-1 bg-transparent px-2 py-1.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 outline-none"
                    />

                    <button
                      id="doc-question-btn"
                      onClick={() => askQuestion()}
                      disabled={!question.trim() || asking}
                      className="btn-primary px-4 py-2 flex items-center justify-center gap-1.5 shadow-xs rounded-xl cursor-pointer disabled:opacity-50 shrink-0 text-xs sm:text-sm font-bold"
                    >
                      <span>Ask AI</span>
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between mt-2 px-1 text-[11px] text-slate-400">
                    <span>Pro tip: You can ask specific questions like "What are the rules in section 3?"</span>
                    <span className="hidden sm:inline">Enter to send • Multi-turn memory active</span>
                  </div>
                </div>
              </motion.div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AskDocumentPage;
