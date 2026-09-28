// DocuFlow AI — Pure Welcome Celebration Board
import React from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
  Sparkles, CheckCircle2, FileText, ArrowRight,
  Zap, Bot, HardDrive, Star,
  Layers, X
} from 'lucide-react';

interface WelcomeProPromptProps {
  isOpen: boolean;
  onClose: () => void;
  transactionData: {
    plan?: string;
    plan_name?: string;
    transaction_id?: string;
    order_id?: string;
    bank_ref?: string;
    invoice_number?: string;
    amount?: number;
    currency?: string;
    payment_method?: string;
    timestamp?: string;
    billing_name?: string;
  } | null;
}

export const WelcomeProPrompt: React.FC<WelcomeProPromptProps> = ({
  isOpen,
  onClose,
  transactionData,
}) => {
  const navigate = useNavigate();

  if (!isOpen || !transactionData) return null;

  const planName = transactionData.plan_name || (transactionData.plan ? `${transactionData.plan.toUpperCase()} Plan` : 'Pro Plan');
  const planKey = (transactionData.plan || 'pro').toLowerCase();

  // Plan perks configuration
  const perks = planKey === 'business' || planKey === 'enterprise' ? [
    { title: 'Unlimited Conversions', desc: 'Convert unlimited files with zero throttling', icon: <Zap className="w-4 h-4 text-amber-400" /> },
    { title: 'Unlimited AI Requests', desc: 'RAG Q&A, invoice parsing, and summarization', icon: <Bot className="w-4 h-4 text-purple-400" /> },
    { title: '100+ GB Cloud Storage', desc: 'Permanent secure storage with 24h retention options', icon: <HardDrive className="w-4 h-4 text-blue-400" /> },
    { title: '500+ MB Max File Size', desc: 'Process massive PDFs, 4K videos, and raw images', icon: <Layers className="w-4 h-4 text-emerald-400" /> },
  ] : planKey === 'student' ? [
    { title: '100 Conversions / Mo', desc: 'High-speed document & media conversions', icon: <Zap className="w-4 h-4 text-blue-400" /> },
    { title: '50 AI Requests / Mo', desc: 'Analyze study guides, textbooks, and receipts', icon: <Bot className="w-4 h-4 text-purple-400" /> },
    { title: '5 GB Cloud Storage', desc: 'Keep your converted academic files accessible', icon: <HardDrive className="w-4 h-4 text-emerald-400" /> },
    { title: '50 MB Max File Size', desc: 'Large slide decks, thesis PDFs, and audio recordings', icon: <Layers className="w-4 h-4 text-amber-400" /> },
  ] : [
    { title: '1,000 Conversions / Mo', desc: 'High-speed document, PDF & media processing', icon: <Zap className="w-4 h-4 text-brand-400" /> },
    { title: '500 AI Document Requests', desc: 'Interactive split-view document Q&A & summarization', icon: <Bot className="w-4 h-4 text-purple-400" /> },
    { title: '25 GB Secure Cloud Storage', desc: 'Saved files, instant downloads & version history', icon: <HardDrive className="w-4 h-4 text-emerald-400" /> },
    { title: '200 MB File Upload Quota', desc: 'Upload large multi-page reports, scans, and audio', icon: <Layers className="w-4 h-4 text-blue-400" /> },
  ];

  const handleAction = (route: string) => {
    onClose();
    navigate(route);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md">
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 25 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.9, y: 25 }}
        transition={{ type: 'spring', damping: 25, stiffness: 300 }}
        className="relative w-full max-w-xl bg-slate-900 border border-brand-500/40 rounded-3xl shadow-2xl overflow-hidden p-6 sm:p-8 text-slate-100 max-h-[95vh] overflow-y-auto"
      >
        {/* Background celebration radial glow */}
        <div className="absolute -top-16 left-1/2 -translate-x-1/2 w-80 h-40 bg-gradient-to-r from-brand-500/25 via-purple-500/25 to-pink-500/20 blur-3xl rounded-full pointer-events-none" />

        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-2 text-slate-400 hover:text-white rounded-full hover:bg-white/10 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Celebratory Icon & Badge */}
        <div className="text-center mb-6">
          <div className="w-16 h-16 sm:w-20 sm:h-20 mx-auto mb-4 rounded-3xl bg-gradient-to-tr from-brand-500 via-indigo-600 to-purple-500 p-0.5 shadow-glow flex items-center justify-center">
            <div className="w-full h-full bg-slate-900 rounded-[22px] flex items-center justify-center">
              <Sparkles className="w-8 h-8 sm:w-10 sm:h-10 text-amber-400 animate-bounce" />
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black tracking-wide uppercase bg-gradient-to-r from-brand-500/20 to-purple-500/20 text-brand-300 border border-brand-500/30 mb-2">
            <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
            <span>{planName} Successfully Activated</span>
          </div>

          <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            Welcome to <span className="gradient-text">DocuFlow AI</span>!
          </h2>

          <p className="text-slate-300 text-xs sm:text-sm mt-2 max-w-md mx-auto leading-relaxed">
            Your transaction was approved and your workspace has been unlocked with full {planName} capabilities.
          </p>
        </div>

        {/* Unlocked Package Perks */}
        <div className="bg-slate-950/70 border border-white/10 rounded-2xl p-4 mb-6 space-y-3">
          <div className="flex items-center justify-between border-b border-white/5 pb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Active Package Privileges
            </span>
            <span className="text-[11px] font-semibold text-emerald-400 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> High-Speed Tier
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {perks.map((p) => (
              <div key={p.title} className="flex items-start gap-2.5 p-2 rounded-xl bg-white/[0.03] border border-white/5">
                <div className="w-7 h-7 rounded-lg bg-slate-900 border border-white/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                  {p.icon}
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white leading-tight">{p.title}</h4>
                  <p className="text-[10px] text-slate-400 leading-tight mt-0.5">{p.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Workflow Quick Action Launchers */}
        <div className="space-y-2.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 text-center mb-1">
            Dive Right Into Your Workflow
          </p>

          <button
            onClick={() => handleAction('/tools/ai/analyzer')}
            className="w-full btn-primary py-3 px-4 rounded-xl font-bold text-sm shadow-glow flex items-center justify-between cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <Bot className="w-4 h-4 text-amber-300" />
              <span>Start Using AI Document Analyser</span>
            </div>
            <ArrowRight className="w-4 h-4" />
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={() => handleAction('/tools')}
              className="btn-secondary py-2.5 px-3 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <Zap className="w-4 h-4 text-brand-400" />
              <span>Explore All Tools</span>
            </button>

            <button
              onClick={() => handleAction('/dashboard')}
              className="btn-secondary py-2.5 px-3 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <FileText className="w-4 h-4 text-purple-400" />
              <span>Open Dashboard</span>
            </button>
          </div>

          <p className="text-center text-[11px] text-slate-500 pt-2">
            Official GST tax invoice and billing history are saved in your Dashboard.
          </p>
        </div>
      </motion.div>
    </div>
  );
};
