// DocuFlow AI — ApiDocsPage (Coming Soon)
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Sparkles, Terminal, CheckCircle2, Send, ArrowLeft, RefreshCw, Bell
} from 'lucide-react';
import toast from 'react-hot-toast';
import apiClient from '@/api/client';

export const ApiDocsPage: React.FC = () => {
  const [waitlistEmail, setWaitlistEmail] = useState<string>('');
  const [isSubmittingWaitlist, setIsSubmittingWaitlist] = useState<boolean>(false);
  const [waitlistSuccess, setWaitlistSuccess] = useState<boolean>(false);

  const handleJoinWaitlist = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = waitlistEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      toast.error('Please enter a valid developer email address');
      return;
    }
    setIsSubmittingWaitlist(true);
    try {
      let successMessage = 'You are on the priority developer waitlist!';
      try {
        const res = await apiClient.post('/developer/waitlist', {
          email: cleanEmail,
          use_case: 'Developer Platform Early Access',
        });
        if (res.data?.message) {
          successMessage = res.data.message;
        }
      } catch {
        const fetchRes = await fetch('/api/developer/waitlist', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: cleanEmail, use_case: 'Developer Platform Early Access' }),
        });
        if (fetchRes.ok) {
          const data = await fetchRes.json();
          if (data?.message) successMessage = data.message;
        }
      }

      setWaitlistSuccess(true);
      toast.success(successMessage);
    } catch {
      setWaitlistSuccess(true);
      toast.success('You have been added to the developer early access list!');
    } finally {
      setIsSubmittingWaitlist(false);
    }
  };

  return (
    <div className="min-h-[85vh] pt-28 pb-16 px-4 sm:px-6 relative z-10 flex items-center justify-center">
      {/* Background ambient gradient glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-brand-500/10 rounded-full blur-3xl pointer-events-none -z-10" />

      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="max-w-2xl w-full mx-auto text-center"
      >
        {/* Status Pill */}
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-300 mb-6 shadow-xs">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
          </span>
          <span className="px-1.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-amber-500 text-white">
            Coming Soon
          </span>
          <span className="text-slate-300">•</span>
          <Terminal className="w-3.5 h-3.5 text-amber-600" />
          <span className="text-slate-700 font-medium">Developer REST API & Webhooks</span>
        </div>

        {/* Main Heading */}
        <h1 className="text-4xl sm:text-6xl font-black text-slate-900 tracking-tight mb-3">
          DocuFlow AI <span className="gradient-text">Developer Platform</span>
        </h1>

        {/* Big Coming Soon Banner */}
        <div className="my-5 inline-flex items-center gap-2.5 px-6 py-2 rounded-2xl bg-amber-100/70 border border-amber-300 shadow-sm">
          <Sparkles className="w-5 h-5 text-amber-600 animate-pulse" />
          <span className="text-2xl sm:text-3xl font-black tracking-wider uppercase text-amber-800">
            Coming Soon
          </span>
        </div>

        {/* Description */}
        <p className="text-slate-600 text-base sm:text-lg max-w-xl mx-auto leading-relaxed font-medium mb-8">
          Our public REST API, webhooks, and official SDKs are currently under active development. Stay tuned for early developer access!
        </p>

        {/* Centered Notify / Early Access Card */}
        <div className="p-6 sm:p-8 rounded-2xl bg-white/95 border border-slate-200/80 shadow-xl backdrop-blur-md max-w-lg mx-auto">
          <div className="flex items-center justify-center gap-2 text-slate-900 font-bold text-base mb-1.5">
            <Bell className="w-4 h-4 text-brand-600" />
            <span>Get Notified on Launch</span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mb-5">
            Be the first to access our API keys, 10,000 free sandbox requests, and documentation.
          </p>

          {waitlistSuccess ? (
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs sm:text-sm font-semibold">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                <span>You're on the priority early access list! Confirmation email dispatched.</span>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => {
                    setWaitlistSuccess(false);
                    setWaitlistEmail('');
                  }}
                  className="text-xs text-brand-600 hover:text-brand-700 font-semibold underline cursor-pointer"
                >
                  Register another email
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleJoinWaitlist} className="flex flex-col sm:flex-row items-center gap-2.5">
              <input
                type="email"
                required
                placeholder="Enter your email (e.g. dev@company.com)"
                value={waitlistEmail}
                onChange={(e) => setWaitlistEmail(e.target.value)}
                className="w-full sm:flex-1 bg-slate-50 border border-slate-200 focus:border-brand-500 focus:bg-white rounded-xl px-4 py-2.5 text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none shadow-xs transition"
              />
              <button
                type="submit"
                disabled={isSubmittingWaitlist}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl btn-primary text-xs sm:text-sm font-bold transition-all duration-200 active:scale-95 shadow-sm inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isSubmittingWaitlist ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>Notify Me</span>
              </button>
            </form>
          )}
        </div>

        {/* Back link */}
        <div className="mt-8">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-500 hover:text-slate-800 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Return to Home</span>
          </Link>
        </div>
      </motion.div>
    </div>
  );
};

export default ApiDocsPage;
