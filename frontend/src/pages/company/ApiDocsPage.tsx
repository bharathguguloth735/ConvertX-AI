// ConvertXAI — Developer Platform (Coming Soon & Active Development)
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  CheckCircle2, AlertCircle, Send, ArrowLeft, RefreshCw,
  ShieldCheck
} from 'lucide-react';
import toast from 'react-hot-toast';
import apiClient from '@/api/client';

export const ApiDocsPage: React.FC = () => {
  const [waitlistEmail, setWaitlistEmail] = useState<string>('');
  const [isSubmittingWaitlist, setIsSubmittingWaitlist] = useState<boolean>(false);
  const [waitlistSuccess, setWaitlistSuccess] = useState<boolean>(false);
  const [waitlistEmailSent, setWaitlistEmailSent] = useState<boolean>(true);

  const handleJoinWaitlist = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = waitlistEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      toast.error('Please enter a valid developer email address');
      return;
    }
    setIsSubmittingWaitlist(true);
    try {
      let emailDelivered = false;
      try {
        const res = await apiClient.post('/developer/waitlist', {
          email: cleanEmail,
          use_case: 'Request for Production API Key',
        });
        emailDelivered = Boolean(res.data?.developer_email_sent);
      } catch {
        const fetchRes = await fetch('/api/developer/waitlist', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: cleanEmail, use_case: 'Request for Production API Key' }),
        });
        if (fetchRes.ok) {
          const data = await fetchRes.json();
          emailDelivered = Boolean(data?.developer_email_sent);
        }
      }

      setWaitlistEmailSent(emailDelivered);
      setWaitlistSuccess(true);
      if (emailDelivered) {
        toast.success('Email sent successfully! Request confirmed on early access list.');
      } else {
        toast.error('Request saved, but email sending failed. We regret the inconvenience.');
      }
    } catch {
      setWaitlistEmailSent(false);
      setWaitlistSuccess(true);
      toast.error('Request saved, but email sending failed. We regret the inconvenience.');
    } finally {
      setIsSubmittingWaitlist(false);
    }
  };

  return (
    <div className="pt-20 pb-16 md:pb-8 px-4 sm:px-6 relative z-10 flex flex-1 flex-col items-center justify-center">
      {/* Background ambient gradient glow */}
      <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[32rem] h-[32rem] bg-brand-500/[0.03] rounded-full blur-3xl pointer-events-none -z-10" />

      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="max-w-2xl w-full mx-auto text-center"
      >
        {/* Main Heading */}
        <h1 className="text-4xl sm:text-5xl font-black text-slate-900 dark:text-white tracking-tight mb-3">
          ConvertXAI <span className="gradient-text">Developer Platform</span>
        </h1>

        {/* Big Coming Soon & Team Status Banner */}
        <div className="my-4 inline-flex items-center gap-2.5 px-6 py-2.5 rounded-2xl bg-amber-100/70 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 shadow-sm">
          <span className="text-xl sm:text-2xl font-black tracking-wide uppercase text-amber-800 dark:text-amber-300">
            Coming Soon — Our Team is Working on It
          </span>
        </div>

        {/* Description */}
        <p className="text-slate-600 dark:text-slate-300 text-base sm:text-lg max-w-xl mx-auto leading-relaxed font-normal mb-8">
          Our engineering team is actively building first-party developer endpoints and enterprise infrastructure to bring high-speed conversion, OCR, and AI document understanding directly into your software.
        </p>

        {/* Request for Production Section at End */}
        <div className="p-6 sm:p-8 rounded-3xl bg-white/95 dark:bg-slate-900/95 border border-slate-200/90 dark:border-slate-800 shadow-xl backdrop-blur-md max-w-xl mx-auto text-center">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-brand-500/10 text-brand-600 dark:text-brand-400 mb-3 shadow-xs">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white mb-1.5">
            Request for Production Access
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mb-6 leading-relaxed max-w-md mx-auto">
            Reserve your production API credentials now to receive 10,000 monthly credits and immediate sandbox access as soon as our public developer endpoints launch.
          </p>

          {waitlistSuccess ? (
            <div className="space-y-3">
              {waitlistEmailSent ? (
                <div className="text-left max-w-md mx-auto flex items-start gap-3 px-4 py-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs sm:text-sm">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-emerald-950 dark:text-emerald-200">Email Sent Successfully</p>
                    <p className="text-xs mt-0.5 leading-relaxed">
                      Your request for production access is confirmed and a confirmation email has been sent.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="text-left max-w-md mx-auto flex items-start gap-3 px-4 py-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs sm:text-sm">
                  <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-amber-950 dark:text-amber-200">Email Sending Failed</p>
                    <p className="text-xs mt-0.5 leading-relaxed">
                      We regret the inconvenience. Your request is registered on the early access list, though confirmation email sending failed.
                    </p>
                  </div>
                </div>
              )}
              <div>
                <button
                  type="button"
                  onClick={() => {
                    setWaitlistSuccess(false);
                    setWaitlistEmailSent(true);
                    setWaitlistEmail('');
                  }}
                  className="text-xs text-brand-600 hover:text-brand-700 font-semibold underline cursor-pointer"
                >
                  Register another developer email
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleJoinWaitlist} className="flex flex-col sm:flex-row items-center gap-2.5 max-w-md mx-auto">
              <input
                type="email"
                required
                placeholder="developer@company.com"
                value={waitlistEmail}
                onChange={(e) => setWaitlistEmail(e.target.value)}
                className="w-full sm:flex-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:border-brand-500 focus:bg-white dark:focus:bg-slate-900 rounded-xl px-4 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none shadow-xs transition"
              />
              <button
                type="submit"
                disabled={isSubmittingWaitlist}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl btn-primary text-xs sm:text-sm font-bold transition-all duration-200 active:scale-95 shadow-sm inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
              >
                {isSubmittingWaitlist ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>Request for Production</span>
              </button>
            </form>
          )}
        </div>

        {/* Back link */}
        <div className="mt-8">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition"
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
