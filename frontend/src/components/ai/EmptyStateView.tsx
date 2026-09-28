import React from 'react';
import { Sparkles, Zap, HelpCircle, Upload, ArrowUp, Check, Cpu } from 'lucide-react';
import toast from 'react-hot-toast';

export interface AIModel {
  id: string;
  name: string;
  icon: string;
  tag: string;
  desc: string;
  speed: string;
  context: string;
}

interface EmptyStateViewProps {
  theme: 'dark' | 'light';
  fileInputRef: React.RefObject<HTMLInputElement>;
  processUploadedFile: (file: File) => void;
  selectedModel?: string;
  setSelectedModel?: (id: string) => void;
  AI_MODELS?: AIModel[];
}

export const EmptyStateView: React.FC<EmptyStateViewProps> = ({
  theme,
  fileInputRef,
  processUploadedFile,
  selectedModel = 'qwen/qwen3.8-27b',
  setSelectedModel,
  AI_MODELS = [],
}) => {
  return (
    <div className="flex-1 flex flex-col justify-between p-4 sm:p-8 overflow-y-auto">
      <div className="my-auto max-w-xl mx-auto text-center space-y-5">
        <div className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold ${theme === 'dark' ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30' : 'bg-blue-50 text-blue-700 border border-blue-200'}`}>
          <Sparkles className="w-4 h-4 text-blue-600" />
          <span>AI Document Intelligence</span>
        </div>

        <div className="space-y-1.5">
          <h2 className={`text-2xl sm:text-3xl font-extrabold tracking-tight ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>
            Instant Document Q&A & Summaries
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 leading-relaxed max-w-md mx-auto">
            Upload any document on the left panel to automatically extract key insights, generate executive summaries, and chat with AI in real time.
          </p>
        </div>

        {/* ─── Dedicated Model Selection Panel ──────────────────────────────── */}
        <div className={`p-4 rounded-2xl border text-left space-y-3 ${theme === 'dark' ? 'bg-[#141A28] border-slate-800' : 'bg-slate-50/90 border-slate-200/80 shadow-2xs'}`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-blue-600" />
              <span className={`text-xs font-bold uppercase tracking-wider ${theme === 'dark' ? 'text-slate-300' : 'text-slate-800'}`}>
                Select AI Engine
              </span>
            </div>
            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${theme === 'dark' ? 'bg-blue-500/20 text-blue-300 border-blue-500/30' : 'bg-blue-50 text-blue-700 border-blue-200'}`}>
              Active: {AI_MODELS.find(m => m.id === selectedModel)?.name || 'Qwen 3.8 27B'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {AI_MODELS.map((m) => {
              const isActive = selectedModel === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    if (setSelectedModel) {
                      setSelectedModel(m.id);
                      toast.success(`Switched AI Engine to ${m.name}`);
                    }
                  }}
                  className={`p-2.5 rounded-xl border text-left transition-all relative cursor-pointer ${
                    isActive
                      ? theme === 'dark'
                        ? 'border-blue-500 bg-blue-950/50 shadow-sm shadow-blue-500/20'
                        : 'border-2 border-blue-600 bg-blue-50/40 shadow-xs ring-2 ring-blue-500/10'
                      : theme === 'dark'
                      ? 'border-white/5 bg-[#172033] hover:border-white/20'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-1.5">
                    <div className="flex items-center gap-2">
                      <span className="text-base">{m.icon}</span>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className={`text-xs font-bold ${isActive ? 'text-blue-900 font-extrabold' : theme === 'dark' ? 'text-slate-200' : 'text-slate-800'}`}>
                            {m.name}
                          </span>
                          <span className={`text-[9px] px-1.5 py-0.2 rounded font-medium ${isActive ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-600'}`}>
                            {m.speed}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 line-clamp-1 mt-0.5">
                          {m.desc}
                        </p>
                      </div>
                    </div>
                    {isActive && (
                      <Check className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Feature Highlights */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
          <div className={`p-3.5 rounded-xl border ${theme === 'dark' ? 'border-white/10 bg-[#172033]/60' : 'border-slate-200/80 bg-slate-50/60 shadow-2xs'}`}>
            <div className="w-7 h-7 rounded-lg bg-blue-50 border border-blue-200/60 flex items-center justify-center text-blue-600 mb-1.5">
              <Zap className="w-3.5 h-3.5" />
            </div>
            <h4 className={`text-xs font-bold ${theme === 'dark' ? 'text-slate-200' : 'text-slate-800'}`}>Neural Summary</h4>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Condenses long PDFs, contracts, and receipts into clear bullet points.
            </p>
          </div>

          <div className={`p-3.5 rounded-xl border ${theme === 'dark' ? 'border-white/10 bg-[#172033]/60' : 'border-slate-200/80 bg-slate-50/60 shadow-2xs'}`}>
            <div className="w-7 h-7 rounded-lg bg-indigo-50 border border-indigo-200/60 flex items-center justify-center text-indigo-600 mb-1.5">
              <HelpCircle className="w-3.5 h-3.5" />
            </div>
            <h4 className={`text-xs font-bold ${theme === 'dark' ? 'text-slate-200' : 'text-slate-800'}`}>Grounded Q&A</h4>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Ask questions in natural language with direct references to your text.
            </p>
          </div>
        </div>

        <div className="pt-1 flex flex-col items-center gap-2.5">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-7 py-3 rounded-xl transition-all shadow-md shadow-blue-500/20 hover:shadow-lg hover:-translate-y-0.5 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Upload Document to Begin</span>
          </button>
          <button
            onClick={() => {
              toast.success('Loading sample document...');
              fetch('/sample.pdf').then(res => res.blob()).then(blob => {
                const file = new File([blob], 'Sample_Document.pdf', { type: 'application/pdf' });
                processUploadedFile(file);
              }).catch(() => {
                toast.error('Sample document not found locally, simulating upload...');
              });
            }}
            className={`text-[11px] font-semibold underline underline-offset-2 cursor-pointer ${theme === 'dark' ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'}`}
          >
            Or try a sample document
          </button>
        </div>
      </div>

      {/* Disabled Question Bar */}
      <div className={`pt-3 border-t ${theme === 'dark' ? 'border-white/10' : 'border-slate-100'}`}>
        <div className="relative flex items-center">
          <input
            type="text"
            disabled
            placeholder="Upload a document to start asking questions..."
            className={`w-full text-sm rounded-full pl-5 pr-12 py-2.5 border cursor-not-allowed ${theme === 'dark' ? 'bg-[#111726] text-slate-500 placeholder:text-slate-600 border-white/5' : 'bg-slate-50 text-slate-400 placeholder:text-slate-400 border-slate-200'}`}
          />
          <div className="absolute right-2 w-7 h-7 rounded-full bg-slate-200 text-slate-400 flex items-center justify-center">
            <ArrowUp className="w-3.5 h-3.5" />
          </div>
        </div>
      </div>
    </div>
  );
};
