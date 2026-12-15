import React from 'react';
import { motion } from 'framer-motion';
import { Check, Copy, Download, Bot, User as UserIcon, Bookmark, Loader2, ArrowUp } from 'lucide-react';
import type { ToolSubscriptionGateState } from '@/hooks/useToolSubscriptionGate';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

interface AnalyzedDoc {
  documentId: string;
  title: string;
  filename: string;
  bullets: string[];
  rawSummary: string;
  fileUrl?: string;
  textContent?: string;
}

interface DocumentSummaryViewProps {
  analyzedDoc: AnalyzedDoc;
  theme: 'dark' | 'light';
  selectedModel: string;
  AI_MODELS: any[];
  setActiveCitationPage: (p: number | null) => void;
  messages: Message[];
  isAsking: boolean;
  handleAsk: (q?: string) => void;
  inputQuestion: string;
  setInputQuestion: (q: string) => void;
  copied: boolean;
  handleCopySummary: () => void;
  handleExportSummary?: () => void;
  gate?: ToolSubscriptionGateState;
  messagesEndRef: React.RefObject<HTMLDivElement | null>;
}

export function renderInlineFormatting(text: string, onPageClick?: (page: number) => void): React.ReactNode {
  const parts = text.split(/(\*\*.*?\*\*|`.*?`|\[(?:Page|p\.)\s*\d+\]|\((?:Page|p\.)\s*\d+\))/gi);
  return parts.map((part, i) => {
    if (!part) return null;

    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={i} className="bg-purple-100 text-purple-800 px-1 py-0.5 rounded text-xs font-mono font-medium">
          {part.slice(1, -1)}
        </code>
      );
    }

    // Page Citation Pill
    const pageMatch = part.match(/[[(](?:Page|p\.)\s*(\d+)[\])]/i);
    if (pageMatch) {
      const pageNum = parseInt(pageMatch[1], 10);
      return (
        <button
          key={i}
          type="button"
          onClick={() => onPageClick && onPageClick(pageNum)}
          className="inline-flex items-center gap-1 mx-1 px-2.5 py-0.5 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 hover:text-blue-900 font-semibold text-xs border border-blue-200 transition-all shadow-2xs cursor-pointer select-none"
          title={`Jump to Page ${pageNum} in document`}
        >
          <Bookmark className="w-3 h-3 text-blue-600" />
          <span>Page {pageNum}</span>
        </button>
      );
    }

    return part;
  });
}

export const MarkdownContent: React.FC<{ content: string; isUser?: boolean; onPageClick?: (p: number) => void }> = ({
  content,
  isUser,
  onPageClick,
}) => {
  if (isUser) {
    return <p className="whitespace-pre-wrap">{content}</p>;
  }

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

  return (
    <div className="space-y-2 text-slate-800 leading-relaxed">
      {segments.map((seg, sIdx) => {
        if (seg.type === 'code') {
          return (
            <div key={sIdx} className="my-2 rounded-xl overflow-hidden bg-slate-950 text-slate-100 text-xs font-mono border border-slate-800 shadow-md">
              {seg.lang && (
                <div className="bg-slate-900 px-3 py-1 text-[10px] text-slate-400 font-semibold border-b border-slate-800 uppercase tracking-wider">
                  {seg.lang}
                </div>
              )}
              <pre className="p-3 overflow-x-auto whitespace-pre leading-relaxed">
                <code>{seg.value}</code>
              </pre>
            </div>
          );
        }

        const lines = seg.value.split('\n');
        return (
          <div key={sIdx} className="space-y-1.5">
            {lines.map((line, idx) => {
              const trimmed = line.trim();
              if (!trimmed) return <div key={idx} className="h-1" />;

              if (trimmed.startsWith('> ')) {
                return (
                  <div key={idx} className="border-l-4 border-purple-400 bg-purple-50/70 pl-3 py-1 my-1 text-xs text-slate-700 italic rounded-r">
                    {renderInlineFormatting(trimmed.slice(2), onPageClick)}
                  </div>
                );
              }

              if (trimmed.startsWith('### ')) {
                return (
                  <h4 key={idx} className="font-bold text-slate-900 text-sm mt-2 mb-0.5">
                    {renderInlineFormatting(trimmed.replace(/^###\s+/, ''), onPageClick)}
                  </h4>
                );
              }

              if (trimmed.startsWith('## ') || trimmed.startsWith('# ')) {
                return (
                  <h3 key={idx} className="font-bold text-slate-900 text-base mt-2 mb-1">
                    {renderInlineFormatting(trimmed.replace(/^#+\s+/, ''), onPageClick)}
                  </h3>
                );
              }

              if (trimmed.startsWith('• ') || trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
                const itemText = trimmed.replace(/^[•\-*]\s+/, '');
                return (
                  <div key={idx} className="flex items-start gap-2 text-sm pl-1">
                    <span className="text-purple-600 font-bold select-none leading-tight">•</span>
                    <span>{renderInlineFormatting(itemText, onPageClick)}</span>
                  </div>
                );
              }

              const numMatch = trimmed.match(/^(\d+)\.\s+(.*)/);
              if (numMatch) {
                return (
                  <div key={idx} className="flex items-start gap-2 text-sm pl-1">
                    <span className="text-purple-600 font-semibold select-none text-xs w-4">{numMatch[1]}.</span>
                    <span>{renderInlineFormatting(numMatch[2], onPageClick)}</span>
                  </div>
                );
              }

              return (
                <p key={idx} className="text-sm">
                  {renderInlineFormatting(line, onPageClick)}
                </p>
              );
            })}
          </div>
        );
      })}
    </div>
  );
};

export const DocumentSummaryView: React.FC<DocumentSummaryViewProps> = ({
  analyzedDoc,
  theme,
  selectedModel,
  AI_MODELS,
  setActiveCitationPage,
  messages,
  isAsking,
  handleAsk,
  inputQuestion,
  setInputQuestion,
  copied,
  handleCopySummary,
  handleExportSummary,
  messagesEndRef,
}) => {
  const suggestedQuestions = [
    "What is the main summary?",
    "What are the key takeaways?",
    "Are there any important dates or deadlines?",
    "What are the key action items or decisions?"
  ];

  return (
    <>
      <div className="flex-1 overflow-y-auto px-6 sm:px-10 py-8 space-y-6">
        {/* Top AI Badge & Tool Heading */}
        <div className="text-center pt-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-semibold mb-2 border border-blue-200/70">
            <Bot className="w-3.5 h-3.5 text-blue-600" />
            <span>AI Document Analysis</span>
          </div>
          <div className="flex justify-center items-center gap-2 mb-2">
            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-widest ${theme === 'dark' ? 'bg-white/10 text-slate-300' : 'bg-slate-100 text-slate-600 border border-slate-200'}`}>
              Model: {AI_MODELS.find(m => m.id === selectedModel)?.name}
            </span>
          </div>
          <h1 className={`text-2xl sm:text-3xl font-extrabold tracking-tight ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>
            Document Summary
          </h1>
        </div>

        {/* Document Heading */}
        <div>
          <h2 className={`text-xl sm:text-2xl font-bold tracking-tight leading-snug ${theme === 'dark' ? 'text-blue-300' : 'text-slate-900'}`}>
            {analyzedDoc.title}
          </h2>
        </div>

        {/* Structured Bullet Points */}
        <div className="space-y-3 pt-1">
          {analyzedDoc.bullets.map((bullet, idx) => (
            <div key={idx} className="flex items-start gap-3">
              <span className="text-blue-600 text-xl leading-none select-none font-bold mt-0.5">
                •
              </span>
              <p className={`text-sm sm:text-base leading-relaxed font-normal ${theme === 'dark' ? 'text-slate-300' : 'text-slate-800'}`}>
                {renderInlineFormatting(bullet, (p) => setActiveCitationPage(p))}
              </p>
            </div>
          ))}
        </div>

        {/* Action Buttons: Copy & Export */}
        <div className={`space-y-3 pt-1 border-b pb-4 ${theme === 'dark' ? 'border-white/10' : 'border-slate-100'}`}>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleCopySummary}
              className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-500" />}
              <span>{copied ? 'Copied' : 'Copy Summary'}</span>
            </button>
            {handleExportSummary && (
              <button
                type="button"
                onClick={handleExportSummary}
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-slate-500" />
                <span>Export .MD</span>
              </button>
            )}
          </div>
        </div>

        {/* Q&A Chat Conversation Stream */}
        {messages.length > 0 && (
          <div className="space-y-4 pt-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-400 uppercase tracking-wider">
              <span>Questions & Answers</span>
              <div className={`h-px flex-1 ${theme === 'dark' ? 'bg-white/10' : 'bg-slate-200'}`} />
            </div>

            {messages.map((msg) => (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={`flex items-start gap-3 ${
                  msg.role === 'user' ? 'justify-end' : 'justify-start'
                }`}
              >
                {msg.role === 'assistant' && (
                  <div className="w-7 h-7 rounded-lg bg-blue-50 border border-blue-200/80 text-blue-600 flex items-center justify-center flex-shrink-0 mt-0.5 shadow-2xs">
                    <Bot className="w-4 h-4" />
                  </div>
                )}

                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-blue-600 text-white font-medium rounded-tr-none shadow-sm'
                      : (theme === 'dark' ? 'bg-[#1a2333] text-slate-200 rounded-tl-none border border-white/5 shadow-sm' : 'bg-slate-50 text-slate-800 rounded-tl-none border border-slate-200 shadow-2xs')
                  }`}
                >
                  <MarkdownContent
                    content={msg.content}
                    isUser={msg.role === 'user'}
                    onPageClick={(p) => setActiveCitationPage(p)}
                  />
                  <div className="flex justify-between items-center mt-1.5">
                    {msg.role === 'assistant' && (
                      <span className="text-[9px] font-semibold uppercase tracking-widest opacity-60">
                        {AI_MODELS.find(m => m.id === selectedModel)?.name}
                      </span>
                    )}
                    <span className="text-[10px] opacity-60 text-right flex-1">
                      {msg.timestamp}
                    </span>
                  </div>
                </div>

                {msg.role === 'user' && (
                  <div className="w-7 h-7 rounded-lg bg-slate-200 text-slate-700 flex items-center justify-center flex-shrink-0 mt-0.5">
                    <UserIcon className="w-4 h-4" />
                  </div>
                )}
              </motion.div>
            ))}

            {isAsking && (
              <div className="flex items-center gap-3">
                <div className="w-7 h-7 rounded-lg bg-purple-100 text-purple-600 flex items-center justify-center flex-shrink-0">
                  <Bot className="w-4 h-4" />
                </div>
                <div className="bg-slate-100 px-4 py-2.5 rounded-2xl text-xs text-slate-500 flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-purple-500" />
                  <span>Searching document and formulating answer...</span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        )}

        {/* Suggested Questions */}
        <div className="pt-2" onClick={(e) => e.stopPropagation()}>
          <p className="text-[11px] font-semibold text-slate-400 mb-2">Suggested questions:</p>
          <div className="flex flex-wrap gap-1.5">
            {suggestedQuestions.map((q, i) => (
              <button
                key={i}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleAsk(q);
                }}
                className="text-xs px-3 py-1 rounded-full bg-slate-100 hover:bg-purple-50 text-slate-700 hover:text-purple-700 border border-slate-200 transition-colors cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Floating Input Bar */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`p-4 sm:p-6 border-t ${theme === 'dark' ? 'border-white/10 bg-[#0A0D14]' : 'border-slate-200 bg-white'}`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            e.stopPropagation();
            handleAsk();
          }}
          className="relative flex items-center"
          onClick={(e) => e.stopPropagation()}
        >
          <input
            type="text"
            value={inputQuestion}
            onChange={(e) => setInputQuestion(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleAsk();
              }
            }}
            onClick={(e) => e.stopPropagation()}
            placeholder="Ask anything about this document..."
            disabled={isAsking}
            className={`w-full text-sm sm:text-base rounded-full pl-5 pr-14 py-3.5 border-2 outline-none shadow-sm transition-all ${theme === 'dark' ? 'bg-[#111726] text-white border-purple-500/30 focus:border-purple-500 placeholder:text-slate-500' : 'bg-white text-slate-900 border-purple-200 focus:border-purple-500 placeholder:text-slate-400'}`}
          />
          <button
            type="submit"
            onClick={(e) => e.stopPropagation()}
            disabled={!inputQuestion.trim() || isAsking}
            className={`absolute right-2 w-10 h-10 rounded-full flex items-center justify-center transition-all ${
              inputQuestion.trim() && !isAsking
                ? 'bg-purple-600 hover:bg-purple-500 text-white shadow-md scale-100 cursor-pointer'
                : 'bg-purple-100 text-purple-300 cursor-not-allowed scale-95'
            }`}
            title="Send Question"
          >
            {isAsking ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ArrowUp className="w-5 h-5 stroke-[2.5]" />
            )}
          </button>
        </form>
      </div>
    </>
  );
};
