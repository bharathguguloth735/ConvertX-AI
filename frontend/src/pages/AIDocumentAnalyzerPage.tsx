// ConvertXAI — Split-View AI Document Analyser & Q&A Assistant
import React, { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useDropzone } from 'react-dropzone';
import {
  Upload,
  FileText,
  Check,
  ZoomIn,
  ZoomOut,
  Loader2,
  Sun,
  Moon,
  ChevronDown,
  Sliders,
} from 'lucide-react';
import apiClient, { uploadWithProgress, streamSSE } from '@/api/client';
import toast from 'react-hot-toast';
import { BackToToolsButton } from '@/components/BackToToolsButton';
import { GuestModeBanner } from '@/tools/common/GuestModeBanner';
import { ToolDropZone } from '@/tools/common/ToolDropZone';
import { DocumentSummaryView } from '../components/ai/DocumentSummaryView';
import { useAICredits } from '@/hooks/useAICredits';
import { AICreditTrackerBanner } from '@/components/ai/AICreditTracker';
import { AICreditGateModal } from '@/components/ai/AICreditGateModal';
import { useToolKeyboardAndPaste } from '@/hooks/useToolKeyboardAndPaste';

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

export interface AnalyzedDoc {
  documentId: string;
  title: string;
  filename: string;
  bullets: string[];
  rawSummary: string;
  fileUrl?: string;
  textContent?: string;
}

export interface AIModel {
  id: string;
  name: string;
  icon: string;
  tag: string;
  desc: string;
  speed: string;
  context: string;
}

export const AI_MODELS: AIModel[] = [
  {
    id: 'qwen/qwen3.8-27b',
    name: 'Qwen 3.8 27B',
    icon: '⚡',
    tag: 'Fastest • 0.36s',
    desc: 'Ultra-fast inference with elite multilingual synthesis and document breakdown',
    speed: '0.36s',
    context: '32k',
  },
  {
    id: 'groq/compound',
    name: 'Groq Compound',
    icon: '🧠',
    tag: 'Multi-Agent',
    desc: 'Autonomous multi-step reasoning ensemble for complex clauses & deep analysis',
    speed: '0.82s',
    context: '128k',
  },
  {
    id: 'groq/compound-mini',
    name: 'Groq Compound Mini',
    icon: '🚀',
    tag: 'Low-Latency',
    desc: 'Real-time conversational streaming and rapid question-answering',
    speed: '0.29s',
    context: '64k',
  },
  {
    id: 'openai/gpt-oss-120b',
    name: 'GPT-OSS 120B',
    icon: '🏛️',
    tag: 'Flagship 120B',
    desc: 'Maximum parameter capacity for exhaustive contracts, research and financial audits',
    speed: '1.20s',
    context: '128k',
  },
  {
    id: 'openai/gpt-oss-20b',
    name: 'GPT-OSS 20B',
    icon: '⚖️',
    tag: 'Balanced',
    desc: 'Balanced throughput for standard invoices, resumes, and business reports',
    speed: '0.45s',
    context: '32k',
  },
];

export const AIDocumentAnalyzerPage: React.FC<{ initialMode?: 'summarize' | 'chat' }> = () => {
  const aiCredits = useAICredits({
    primaryProcess: 'summarize_file',
    secondaryProcess: 'ask_document_stream',
    processLabel: 'Analyze Upload',
    secondaryLabel: 'Q&A Answer',
  });
  const location = useLocation();
  const [analyzedDoc, setAnalyzedDoc] = useState<AnalyzedDoc | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputQuestion, setInputQuestion] = useState<string>('');
  const [isAsking, setIsAsking] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [activeCitationPage, setActiveCitationPage] = useState<number | null>(null);
  const [theme, setTheme] = useState<'dark' | 'light'>('light');
  const [selectedModel, setSelectedModel] = useState<string>('qwen/qwen3.8-27b');
  const [isModelDropdownOpen, setIsModelDropdownOpen] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Cleanup object URL on unmount or when analyzedDoc changes to avoid memory leaks
  useEffect(() => {
    return () => {
      if (analyzedDoc?.fileUrl && analyzedDoc.fileUrl.startsWith('blob:')) {
        URL.revokeObjectURL(analyzedDoc.fileUrl);
      }
    };
  }, [analyzedDoc?.fileUrl]);

  const processUploadedFile = async (file: File) => {
    if (!aiCredits.ensureCanRun('summarize_file', 'Analyze Upload')) return;
    setSelectedFile(file);
    setIsProcessing(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('style', 'detailed');
      fd.append('model', selectedModel);

      const { data } = await uploadWithProgress('/ai/summarize-file', fd, () => { });

      const objectUrl = URL.createObjectURL(file);

      const bullets = Array.isArray(data.bullet_points) && data.bullet_points.length > 0
        ? data.bullet_points
        : (data.summary ? data.summary.split('\n').filter((l: string) => l.trim().length > 10) : [
          `Document '${file.name}' successfully analyzed.`,
          "Ask any question below to extract specific details."
        ]);

      const docTitle = data.document_title || file.name.replace(/\.[^/.]+$/, "").replace(/[-_]/g, " ");

      let textContent = '';
      if (file.name.toLowerCase().endsWith('.txt')) {
        try {
          textContent = await file.text();
        } catch {
          textContent = '';
        }
      }

      setAnalyzedDoc({
        documentId: data.document_id || data.file_id,
        title: docTitle,
        filename: file.name,
        bullets: bullets,
        rawSummary: data.summary || '',
        fileUrl: objectUrl,
        textContent: textContent || undefined,
      });

      setMessages([
        {
          id: 'doc-uploaded',
          role: 'assistant',
          content: `I've analyzed **${file.name}**. Review the summary above or ask any specific question about the document below!`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        }
      ]);
      aiCredits.syncCredits(data?.credits);
      toast.success('Document analyzed successfully!');
    } catch (err: any) {
      if (!analyzedDoc) {
        setSelectedFile(null);
      }
      aiCredits.handleAIError(err, err?.response?.data?.detail || 'Failed to analyze document. Please try again.');
    } finally {
      setIsProcessing(false);
    }
  };

  // Handle incoming file from location.state if navigated from another page
  useEffect(() => {
    const passedFile = (location.state as any)?.initialFile;
    if (passedFile instanceof File) {
      processUploadedFile(passedFile);
    }
  }, [location.state]);

  // Dropzone for document upload
  const onDrop = (acceptedFiles: File[]) => {
    if (acceptedFiles.length > 0) {
      processUploadedFile(acceptedFiles[0]);
    }
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf'],
      'image/*': ['.png', '.jpg', '.jpeg', '.webp'],
      'text/plain': ['.txt'],
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
    },
    maxFiles: 1,
    noClick: !!analyzedDoc,
    noKeyboard: !!analyzedDoc,
  });

  useToolKeyboardAndPaste({
    acceptExtensions: ['pdf', 'image/*', 'txt', 'docx'],
    multiple: false,
    onPasteFiles: (pasted) => processUploadedFile(pasted[0]),
    pasteToastLabel: 'AI Document Analyzer',
    unsupportedPasteMessage: 'Please paste a PDF, DOCX, TXT, or image file.',
    disabled: isProcessing || Boolean(aiCredits.gateReason),
  });

  const handleAsk = async (customPrompt?: string) => {
    const q = (customPrompt || inputQuestion).trim();
    if (!q || isAsking) return;

    if (!analyzedDoc?.documentId) {
      toast.error('Please upload a document first before asking questions.');
      return;
    }

    const userMsg: Message = {
      id: String(Date.now()),
      role: 'user',
      content: q,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const botMsgId = String(Date.now() + 1);
    const botPlaceholderMsg: Message = {
      id: botMsgId,
      role: 'assistant',
      content: '',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages(prev => [...prev, userMsg, botPlaceholderMsg]);
    setInputQuestion('');
    setIsAsking(true);

    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 50);

    let streamedContent = '';

    try {
      await streamSSE(
        '/ai/ask-document/stream',
        {
          document_id: analyzedDoc.documentId,
          question: q,
          model: selectedModel,
        },
        (token: string) => {
          streamedContent += token;
          setMessages(prev =>
            prev.map(m => (m.id === botMsgId ? { ...m, content: streamedContent } : m))
          );
          messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        },
        (doneData: any) => {
          if (doneData?.credits) {
            aiCredits.syncCredits(doneData.credits);
          }
          if (!streamedContent) {
            setMessages(prev =>
              prev.map(m =>
                m.id === botMsgId
                  ? { ...m, content: "I could not locate this information in the uploaded document." }
                  : m
              )
            );
          }
        }
      );
    } catch (sseErr: any) {
      if (aiCredits.handleAIError(sseErr)) {
        setMessages(prev => prev.filter(m => m.id !== botMsgId));
      } else {
        // Fallback to standard non-streaming API if SSE transport fails
        try {
          const { data } = await apiClient.post('/ai/ask-document', {
            document_id: analyzedDoc.documentId,
            question: q,
            model: selectedModel,
          });
          aiCredits.syncCredits(data?.credits);
          setMessages(prev =>
            prev.map(m =>
              m.id === botMsgId
                ? { ...m, content: data.answer || "I could not locate this in the uploaded document." }
                : m
            )
          );
        } catch (err: any) {
          aiCredits.handleAIError(err, 'Failed to get answer. Please try again.');
          setMessages(prev => prev.filter(m => m.id !== botMsgId));
        }
      }
    } finally {
      setIsAsking(false);
      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    }
  };

  const handleCopySummary = () => {
    if (!analyzedDoc) return;
    const textToCopy = `${analyzedDoc.title}\n\n${analyzedDoc.bullets.map(b => `• ${b}`).join('\n')}`;
    navigator.clipboard.writeText(textToCopy);
    setCopied(true);
    toast.success('Summary copied to clipboard!');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleExportSummary = () => {
    if (!analyzedDoc) return;
    const content = `# ${analyzedDoc.title}\n\n${analyzedDoc.bullets.map((b) => `- ${b}`).join('\n')}\n`;
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(analyzedDoc.filename || 'analysis').replace(/\.[^/.]+$/, '')}_summary.md`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Summary exported as Markdown!');
  };

  const activeModel = AI_MODELS.find(m => m.id === selectedModel) || AI_MODELS[0];

  if (!analyzedDoc) {
    return (
      <div className="pt-[62px] sm:pt-[64px] lg:pt-[70px] pb-4 sm:pb-6 px-3 sm:px-4 lg:px-8 relative z-10 text-slate-900 overflow-x-hidden">
        <div className="max-w-7xl mx-auto space-y-1.5 sm:space-y-2">
          {/* Navigation & Header Status */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <BackToToolsButton defaultCategory="ai" />
              <div className="hidden md:flex items-center gap-2 text-xs text-slate-500 font-medium whitespace-nowrap">
                <span className="font-bold text-slate-800">AI Document Analyser</span>
                <span className="text-slate-300">•</span>
                <span className="text-slate-500">Interactive Intelligence Studio</span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="flex items-center gap-1.5 sm:gap-2 text-xs font-semibold px-2.5 sm:px-3 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 shadow-2xs whitespace-nowrap">
                <FileText className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>Interactive Split-View AI</span>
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
            secondaryCost={aiCredits.secondaryCost}
            processLabel={aiCredits.processLabel}
            secondaryLabel={aiCredits.secondaryLabel}
            freeCreditsOnSignup={aiCredits.freeCreditsOnSignup}
            guestTrial={aiCredits.guestTrial}
            supportsUploadAndQa
            onTriggerLoginGate={() =>
              aiCredits.setGateReason({
                kind: 'guest_login_required',
                message: 'Your 1-time free guest AI trial is complete. Log in or sign up free to claim 20 AI Credits.',
                freeCreditsOnSignup: 20,
              })
            }
          />

          {/* Horizontal 2-Column Studio Workbench */}
          <ToolDropZone
            title="AI Document Analyser"
            description="Split-view document reader, automatic summarizer and Q&A assistant."
            icon={<FileText className="w-7 h-7 text-blue-600" />}
            acceptedFormats={['pdf', 'docx', 'txt', 'png', 'jpg', 'webp']}
            maxSizeMB={50}
            getRootProps={getRootProps}
            getInputProps={getInputProps}
            isDragActive={isDragActive}
            selectedFile={selectedFile}
            uploadedFileName={selectedFile?.name}
            uploadedFileSize={selectedFile?.size}
            isUploading={isProcessing}
            uploadStatusText={`Analyzing document with ${activeModel.name}...`}
            onClearFile={() => {
              setSelectedFile(null);
              setAnalyzedDoc(null);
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
                  {isProcessing ? (
                    <div className="flex flex-col items-center justify-center p-6 text-center space-y-3 bg-white rounded-xl border border-blue-100 shadow-2xs">
                      <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
                      <div>
                        <p className="font-bold text-slate-900 text-sm">Analyzing Document with AI...</p>
                        <p className="text-xs text-slate-500 mt-0.5">Synthesizing summaries & vector context with {activeModel.name}</p>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                            Select AI Engine
                          </label>
                          <span className="text-[10px] font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200/60">
                            Active: {activeModel.name}
                          </span>
                        </div>

                        <div className="space-y-2">
                          {AI_MODELS.map((m) => {
                            const isActive = selectedModel === m.id;
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => {
                                  setSelectedModel(m.id);
                                  toast.success(`Active AI Model set to ${m.name}`);
                                }}
                                className={`w-full text-left p-2.5 rounded-xl border transition-all flex items-start gap-2.5 cursor-pointer ${isActive
                                    ? 'bg-blue-50/90 border-blue-500 shadow-2xs ring-2 ring-blue-500/20'
                                    : 'bg-white border-slate-200/80 hover:border-slate-300 hover:bg-slate-50'
                                  }`}
                              >
                                <span className="text-base mt-0.5">{m.icon}</span>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center justify-between gap-1">
                                    <span className={`text-xs font-bold ${isActive ? 'text-blue-900' : 'text-slate-900'} truncate`}>
                                      {m.name}
                                    </span>
                                    <span className="text-[9px] px-1.5 py-0.2 rounded font-semibold bg-slate-100 text-slate-700 shrink-0">
                                      {m.speed}
                                    </span>
                                  </div>
                                  <p className="text-[10px] text-slate-500 line-clamp-1 mt-0.5 leading-snug">
                                    {m.desc}
                                  </p>
                                </div>
                                {isActive && <Check className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-200 text-xs text-slate-500 space-y-1.5">
                        <div className="flex justify-between">
                          <span className="text-slate-400">Analysis Features:</span>
                          <span className="font-semibold text-blue-700">Split-View Reader • Summaries • Q&A</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Max Context Window:</span>
                          <span className="font-semibold text-slate-800">{activeModel.context} tokens</span>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            }
          />
        </div>
      </div>
    );
  }

  return (
    <div className={`flex-1 flex flex-col pt-16 transition-colors duration-300 ${theme === 'dark' ? 'bg-[#090D16] text-slate-100' : 'bg-[#F8FAFC] text-slate-900'}`}>
      {/* Top Header Bar */}
      <div className={`h-14 border-b px-4 sm:px-6 flex items-center justify-between z-20 transition-colors duration-300 ${theme === 'dark' ? 'border-slate-800 bg-[#0E1322]/95 text-white' : 'border-slate-200/90 bg-white/95 text-slate-900 shadow-[0_1px_3px_rgba(0,0,0,0.02)]'} backdrop-blur-md`}>
        <div className="flex items-center gap-3">
          <BackToToolsButton
            defaultCategory="ai"
            label="Back"
            className={`flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg border transition-colors ${theme === 'dark' ? 'text-slate-300 hover:text-white bg-white/5 border-white/10' : 'text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 border-slate-200'}`}
          />
          <div className={`h-4 w-px ${theme === 'dark' ? 'bg-white/10' : 'bg-slate-200'}`} />
          <div className="flex items-center gap-2">
            <span className={`font-bold text-sm tracking-tight flex items-center gap-1.5 ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>
              <FileText className="w-4 h-4 text-blue-600" />
              <span>AI Document Analyser</span>
            </span>
            <span className="text-[10px] uppercase tracking-wider bg-blue-50 text-blue-700 font-semibold px-2 py-0.5 rounded border border-blue-200/60">
              Interactive
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Upload New Document Button */}
          <button
            onClick={() => {
              setAnalyzedDoc(null);
              setSelectedFile(null);
              setMessages([]);
            }}
            className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-xl border transition-all cursor-pointer ${theme === 'dark' ? 'bg-blue-600/20 border-blue-500/40 text-blue-300 hover:bg-blue-600/30' : 'bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100'}`}
            title="Upload another document"
          >
            <Upload className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Upload Another</span>
          </button>

          {/* Model Selector Dropdown */}
          <div className="relative">
            <button
              onClick={() => setIsModelDropdownOpen(!isModelDropdownOpen)}
              className={`flex items-center gap-2 text-xs font-semibold px-3 py-1.5 rounded-xl transition-all border cursor-pointer ${theme === 'dark' ? 'bg-[#111726] border-white/15 hover:bg-[#1a2333] text-white shadow-sm' : 'bg-white border-slate-200 hover:border-blue-400 text-slate-800 shadow-2xs'}`}
            >
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              <span>{activeModel.icon}</span>
              <span className="font-bold">{activeModel.name}</span>
              <span className="hidden md:inline text-[9px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-medium">
                {activeModel.speed}
              </span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isModelDropdownOpen ? 'rotate-180 text-blue-600' : 'opacity-50'}`} />
            </button>
            {isModelDropdownOpen && (
              <div className={`absolute top-full right-0 mt-2 w-80 rounded-2xl border shadow-2xl z-50 overflow-hidden ${theme === 'dark' ? 'bg-[#111726] border-white/10 shadow-black/80' : 'bg-white border-slate-200 shadow-slate-300/50'}`}>
                <div className={`px-3.5 py-2.5 border-b text-xs font-bold uppercase tracking-wider flex items-center justify-between ${theme === 'dark' ? 'border-white/10 text-slate-400' : 'border-slate-100 text-slate-500 bg-slate-50'}`}>
                  <span>Switch AI Engine</span>
                  <span className="text-[10px] lowercase font-normal">Active: {activeModel.name}</span>
                </div>
                <div className="p-1.5 space-y-1">
                  {AI_MODELS.map(m => (
                    <button
                      key={m.id}
                      onClick={() => {
                        setSelectedModel(m.id);
                        setIsModelDropdownOpen(false);
                        toast.success(`Active AI Model set to ${m.name}`);
                      }}
                      className={`w-full text-left px-3 py-2.5 rounded-xl flex items-start gap-2.5 transition-all cursor-pointer ${selectedModel === m.id ? (theme === 'dark' ? 'bg-blue-600/20 border border-blue-500/40' : 'bg-blue-50/80 border border-blue-200') : (theme === 'dark' ? 'hover:bg-white/5' : 'hover:bg-slate-50')}`}
                    >
                      <span className="text-lg mt-0.5">{m.icon}</span>
                      <div className="flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className={`text-xs font-bold ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>{m.name}</span>
                          <span className="text-[9px] px-1.5 py-0.2 rounded font-semibold bg-slate-100 text-slate-700">{m.tag}</span>
                        </div>
                        <div className={`text-[10px] mt-0.5 line-clamp-1 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>{m.desc}</div>
                      </div>
                      {selectedModel === m.id && <Check className="w-4 h-4 text-blue-600 mt-1 shrink-0" />}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Theme Toggle */}
          <button
            onClick={() => setTheme(t => t === 'dark' ? 'light' : 'dark')}
            className={`p-1.5 rounded-lg transition-colors border cursor-pointer ${theme === 'dark' ? 'bg-[#111726] border-white/10 hover:bg-[#1a2333] text-slate-300 hover:text-white' : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-600 hover:text-slate-900 shadow-xs'}`}
            title="Toggle Theme"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <input
            type="file"
            ref={fileInputRef}
            className="hidden"
            accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.docx"
            onChange={(e) => {
              if (e.target.files && e.target.files[0]) {
                processUploadedFile(e.target.files[0]);
              }
            }}
          />
        </div>
      </div>

      {/* Main Split Screen Area */}
      <div {...getRootProps()} className="flex-1 grid grid-cols-1 lg:grid-cols-2 relative overflow-hidden">
        <input {...getInputProps()} />

        {/* Drag & Drop Overlay */}
        {isDragActive && (
          <div className="absolute inset-0 bg-blue-600/20 backdrop-blur-sm border-2 border-dashed border-blue-400 z-50 flex items-center justify-center pointer-events-none">
            <div className="bg-slate-900/90 p-6 rounded-2xl border border-blue-400/40 text-center shadow-2xl">
              <Upload className="w-10 h-10 text-blue-400 mx-auto mb-2 animate-bounce" />
              <p className="font-bold text-white text-base">Drop your document here</p>
              <p className="text-xs text-slate-400">PDF, DOCX, TXT, PNG, or JPG</p>
            </div>
          </div>
        )}

        {/* ─── LEFT PANEL: DOCUMENT PREVIEW OR LOADER ──────────────────────────── */}
        <div
          onClick={(e) => e.stopPropagation()}
          className={`border-r flex flex-col h-[calc(100vh-7.5rem)] overflow-hidden transition-colors duration-300 ${theme === 'dark' ? 'border-slate-800 bg-[#0B0F1A]' : 'border-slate-200/80 bg-[#F1F5F9]'}`}
        >
          {/* Document Canvas Toolbar */}
          <div className={`h-10 border-b px-4 flex items-center justify-between text-xs transition-colors duration-300 ${theme === 'dark' ? 'bg-[#0E1322] border-slate-800 text-slate-400' : 'bg-white border-slate-200/80 text-slate-600'}`}>
            <div className="flex items-center gap-2 truncate">
              <FileText className="w-3.5 h-3.5 text-brand-600 flex-shrink-0" />
              <span className={`truncate font-semibold ${theme === 'dark' ? 'text-slate-300' : 'text-slate-700'}`}>
                {analyzedDoc?.filename || 'Document Preview'}
              </span>
            </div>

            {analyzedDoc?.fileUrl && (
              <div className="flex items-center gap-1.5 flex-shrink-0">
                <button
                  onClick={() => setZoomLevel(prev => Math.max(60, prev - 15))}
                  className="p-1 hover:text-white rounded hover:bg-white/5 transition-colors cursor-pointer"
                  title="Zoom Out"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="text-[11px] font-mono text-slate-500 w-10 text-center">
                  {zoomLevel}%
                </span>
                <button
                  onClick={() => setZoomLevel(prev => Math.min(160, prev + 15))}
                  className="p-1 hover:text-white rounded hover:bg-white/5 transition-colors cursor-pointer"
                  title="Zoom In"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Document Content or Dropzone */}
          <div className="flex-1 overflow-auto p-4 sm:p-6 flex items-center justify-center">
            {isProcessing ? (
              <div className="text-center space-y-3">
                <Loader2 className="w-10 h-10 text-brand-600 animate-spin mx-auto" />
                <p className={`text-sm font-bold ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>
                  Analyzing document with {activeModel.name}...
                </p>
                <p className="text-xs text-slate-500">Extracting text, layout structure & neural summaries</p>
              </div>
            ) : analyzedDoc?.fileUrl ? (
              <div
                className="w-full h-full flex items-center justify-center transition-transform duration-200"
                style={{ transform: `scale(${zoomLevel / 100})`, transformOrigin: 'top center' }}
              >
                {analyzedDoc.fileUrl.endsWith('.pdf') || analyzedDoc.filename.toLowerCase().endsWith('.pdf') ? (
                  <div className="w-full h-full bg-white rounded-xl shadow-lg border border-slate-200 overflow-hidden">
                    <iframe
                      src={activeCitationPage ? `${analyzedDoc.fileUrl}#page=${activeCitationPage}` : analyzedDoc.fileUrl}
                      title="PDF Preview"
                      className="w-full h-[650px] border-0 rounded"
                    />
                  </div>
                ) : analyzedDoc.textContent ? (
                  <div className="w-full h-[650px] p-4 text-xs font-mono text-slate-800 bg-white rounded-xl overflow-y-auto whitespace-pre-wrap border border-slate-200 select-text shadow-sm">
                    {analyzedDoc.textContent}
                  </div>
                ) : analyzedDoc.filename.toLowerCase().endsWith('.docx') || analyzedDoc.filename.toLowerCase().endsWith('.doc') ? (
                  <div className="w-full h-[650px] p-8 flex flex-col items-center justify-center text-center bg-white rounded-xl border border-slate-200 shadow-sm">
                    <div className="w-16 h-16 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center mb-4 shadow-sm border border-brand-200/60">
                      <FileText className="w-8 h-8" />
                    </div>
                    <h3 className="font-bold text-slate-900 text-base mb-1">{analyzedDoc.filename}</h3>
                    <p className="text-xs text-slate-500 max-w-sm">
                      Word Document processed and indexed. Ask questions in the right panel or view the generated executive summary.
                    </p>
                  </div>
                ) : (
                  <img
                    src={analyzedDoc.fileUrl}
                    alt={analyzedDoc.filename}
                    className="max-w-full h-auto object-contain rounded-xl shadow-sm border border-slate-200"
                  />
                )}
              </div>
            ) : null}
          </div>
        </div>

        {/* ─── RIGHT PANEL: AI INTELLIGENCE & CHAT ─────────────────────────────── */}
        <div
          onClick={(e) => e.stopPropagation()}
          className={`flex flex-col h-[calc(100vh-7.5rem)] overflow-hidden transition-colors duration-300 ${theme === 'dark' ? 'bg-[#0E1322] text-slate-100' : 'bg-white text-slate-900'}`}
        >
          {analyzedDoc ? (
            <DocumentSummaryView
              analyzedDoc={analyzedDoc}
              theme={theme}
              selectedModel={selectedModel}
              AI_MODELS={AI_MODELS}
              setActiveCitationPage={setActiveCitationPage}

              messages={messages}
              isAsking={isAsking}
              handleAsk={handleAsk}
              inputQuestion={inputQuestion}
              setInputQuestion={setInputQuestion}
              copied={copied}
              handleCopySummary={handleCopySummary}
              handleExportSummary={handleExportSummary}
              messagesEndRef={messagesEndRef}
            />
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
              <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
              <p className="font-bold text-slate-800 text-sm">Processing Document Intelligence...</p>
              <p className="text-xs text-slate-500">Summary and Q&A will appear here once analysis completes.</p>
            </div>
          )}
        </div>
      </div>
      <AICreditGateModal reason={aiCredits.gateReason} onClose={aiCredits.clearGateReason} />
    </div>
  );
};

export default AIDocumentAnalyzerPage;
