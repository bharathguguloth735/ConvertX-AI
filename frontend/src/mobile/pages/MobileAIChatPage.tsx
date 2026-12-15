// ConvertXAI — Mobile AI Chat / Ask Document Screen
import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Paperclip, Send, Copy, Download, RefreshCw, FileText,
  X, Bot, Clock, Check
} from 'lucide-react';
import { MobileLayout } from '../components/MobileLayout';
import apiClient from '@/api/client';

interface Message {
  id: string;
  role: 'user' | 'ai';
  content: string;
  timestamp: Date;
  isStreaming?: boolean;
}

interface UploadedDoc {
  id?: string;
  name: string;
  size: string;
  pages?: number;
}

const quickPrompts = [
  'Summarize this document',
  'What are the key points?',
  'Extract action items',
  'List all dates mentioned',
];

const MobileAIChatPage: React.FC = () => {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      role: 'ai',
      content: 'Upload a document to start a real AI conversation. I will answer based on your actual file content and the authenticated backend state.',
      timestamp: new Date(),
    },
  ]);
  const [inputValue, setInputValue] = useState('');
  const [selectedDoc, setSelectedDoc] = useState<UploadedDoc | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const sizeMB = (file.size / (1024 * 1024)).toFixed(1);

    try {
      const formData = new FormData();
      formData.append('file', file);
      const { data } = await apiClient.post('/files/upload', formData);
      setSelectedDoc({
        id: data.file_id || data.id,
        name: file.name,
        size: `${sizeMB} MB`,
        pages: data.metadata?.pages,
      });
    } catch {
      setSelectedDoc({
        name: file.name,
        size: `${sizeMB} MB`,
      });
    }
    e.target.value = '';
  };

  const handleSend = async () => {
    const text = inputValue.trim();
    if (!text) return;

    const userMsg: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: text,
      timestamp: new Date(),
    };
    setMessages(prev => [...prev, userMsg]);
    setInputValue('');
    setIsLoading(true);

    const aiMsgId = (Date.now() + 1).toString();

    try {
      if (selectedDoc?.id) {
        const { data } = await apiClient.post('/ai/ask-document', {
          file_id: selectedDoc.id,
          question: text,
        });
        setMessages(prev => [...prev, {
          id: aiMsgId,
          role: 'ai',
          content: data.answer || data.response || 'I could not generate a response for this document yet.',
          timestamp: new Date(),
        }]);
      } else {
        setMessages(prev => [...prev, {
          id: aiMsgId,
          role: 'ai',
          content: 'Please upload a document first so I can answer questions using the actual file content.',
          timestamp: new Date(),
        }]);
      }
    } catch (err) {
      setMessages(prev => [...prev, {
        id: aiMsgId,
        role: 'ai',
        content: 'The AI service is temporarily unavailable. Please try again with a valid uploaded document.',
        timestamp: new Date(),
      }]);
    }
    setIsLoading(false);
  };

  const handleCopy = (id: string, content: string) => {
    navigator.clipboard.writeText(content);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleQuickPrompt = (prompt: string) => {
    setInputValue(prompt);
  };

  return (
    <MobileLayout title="Ask Your Document" showBack rightAction={
      <button className="mobile-header-btn" aria-label="History">
        <Clock className="w-5 h-5" />
      </button>
    }>
      <div className="mobile-ai-chat-page">
        {/* Selected Document Card */}
        {selectedDoc && (
          <motion.div
            className="mobile-ai-doc-card"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <div className="mobile-ai-doc-icon">
              <FileText className="w-5 h-5 text-red-500" />
            </div>
            <div className="mobile-ai-doc-info">
              <p className="mobile-ai-doc-name">{selectedDoc.name}</p>
              <p className="mobile-ai-doc-meta">
                {selectedDoc.size}{selectedDoc.pages ? ` • ${selectedDoc.pages} pages` : ''}
              </p>
            </div>
            <button onClick={() => setSelectedDoc(null)} className="mobile-ai-doc-remove">
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}

        {/* Quick Prompts */}
        {messages.length <= 1 && (
          <div className="mobile-ai-quick-prompts">
            {quickPrompts.map(p => (
              <button key={p} className="mobile-ai-quick-btn" onClick={() => handleQuickPrompt(p)}>
                {p}
              </button>
            ))}
          </div>
        )}

        {/* Chat Messages */}
        <div className="mobile-ai-chat-messages">
          <AnimatePresence>
            {messages.map((msg) => (
              <motion.div
                key={msg.id}
                className={`mobile-ai-msg ${msg.role}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
              >
                {msg.role === 'ai' && (
                  <div className="mobile-ai-msg-avatar">
                    <Bot className="w-4 h-4 text-violet-600" />
                  </div>
                )}
                <div className={`mobile-ai-msg-bubble ${msg.role}`}>
                  <div className="mobile-ai-msg-content">
                    {msg.content.split('\n').map((line, lineIdx) => (
                      <span key={lineIdx}>
                        {lineIdx > 0 && <br />}
                        {line
                          .replace(/• /g, '\u2022 ')
                          .split(/\*\*(.*?)\*\*/g)
                          .map((segment, segIdx) =>
                            segIdx % 2 === 1 ? <strong key={segIdx}>{segment}</strong> : segment
                          )}
                      </span>
                    ))}
                  </div>
                  {msg.role === 'ai' && msg.content && !msg.isStreaming && (
                    <div className="mobile-ai-msg-actions">
                      <button onClick={() => handleCopy(msg.id, msg.content)}>
                        {copiedId === msg.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedId === msg.id ? 'Copied' : 'Copy'}
                      </button>
                      <button>
                        <Download className="w-3.5 h-3.5" /> Download
                      </button>
                      <button onClick={() => {
                        const last = messages.filter(m => m.role === 'user').pop();
                        if (last) { setInputValue(last.content); }
                      }}>
                        <RefreshCw className="w-3.5 h-3.5" /> Regenerate
                      </button>
                    </div>
                  )}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>

          {isLoading && (
            <div className="mobile-ai-typing">
              <div className="mobile-ai-msg-avatar">
                <Bot className="w-4 h-4 text-violet-600" />
              </div>
              <div className="mobile-ai-typing-dots">
                <span /><span /><span />
              </div>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        {/* Chat Input */}
        <div className="mobile-ai-chat-input-bar">
          <input
            type="file"
            ref={fileInputRef}
            className="hidden"
            accept=".pdf,.doc,.docx,.txt,.xlsx,.pptx,.csv"
            onChange={handleFileUpload}
          />
          <button
            className="mobile-ai-attach-btn"
            onClick={() => fileInputRef.current?.click()}
            aria-label="Attach file"
          >
            <Paperclip className="w-5 h-5" />
          </button>
          <input
            type="text"
            className="mobile-ai-chat-input"
            placeholder="Ask a question..."
            value={inputValue}
            onChange={e => setInputValue(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
          />
          <button
            className={`mobile-ai-send-btn ${inputValue.trim() ? 'active' : ''}`}
            onClick={handleSend}
            disabled={!inputValue.trim() || isLoading}
            aria-label="Send"
          >
            <Send className="w-5 h-5" />
          </button>
        </div>
      </div>
    </MobileLayout>
  );
};

export default MobileAIChatPage;
