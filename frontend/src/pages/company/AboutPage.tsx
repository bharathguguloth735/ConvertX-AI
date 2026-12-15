// ConvertXAI — AboutPage
import React from 'react';
import { Link } from 'react-router-dom';
import {
  Zap, Lock, Cpu, Layers, ShieldCheck, Key, BookOpen, FileText
} from 'lucide-react';

// ─── ABOUT PAGE ───────────────────────────────────────────────────────────────

export const AboutPage: React.FC = () => {
  return (
    <div className="pt-20 pb-16 md:pb-8 px-4 sm:px-6 relative z-10">
      <div className="max-w-5xl mx-auto space-y-10">
        {/* Hero */}
        <div className="text-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 mb-4 shadow-xs">
            <span>The All-In-One Document Platform</span>
          </div>
          <h1 className="text-4xl sm:text-6xl font-black text-slate-900 tracking-tight mb-4 leading-tight">
            About <span className="gradient-text">ConvertXAI</span>
          </h1>
          <p className="text-slate-600 text-base sm:text-lg max-w-2xl mx-auto leading-relaxed font-medium">
            We are building the modern standard for document transformation, media processing, and document understanding — powered by state-of-the-art AI.
          </p>
        </div>

        {/* Mission Section */}
        <div className="bg-white rounded-2xl p-8 sm:p-10 border border-slate-200 shadow-sm relative overflow-hidden">
          <div className="hero-glow w-72 h-72 bg-blue-500/5 -top-10 -right-10 pointer-events-none" />
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mb-4">Our Mission</h2>
          <p className="text-slate-700 text-base sm:text-lg leading-relaxed mb-6 font-medium">
            Every day, millions of professionals and developers struggle with fragmented document utilities — converters that bombard users with ads, desktop software that takes hours to install, and disconnected AI tools.
          </p>
          <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
            ConvertXAI brings PDF manipulation, audio/video encoding, document intelligence, and generative AI under one unified, lightning-fast workspace. We treat documents not just as static files, but as rich data waiting to be queried, summarized, translated, and automated.
          </p>
        </div>

        {/* 4 Pillars */}
        <div>
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 text-center mb-10">
            Engineered on <span className="gradient-text">Core Principles</span>
          </h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              {
                icon: <Lock className="w-6 h-6 text-emerald-600" />,
                title: 'Zero Data Retention',
                desc: 'All processed documents are encrypted in-transit and automatically purged after 24 hours. Your sensitive data remains private.',
              },
              {
                icon: <Zap className="w-6 h-6 text-blue-600" />,
                title: 'Instant Execution',
                desc: 'High-performance async backend with PyMuPDF, FFmpeg, and GPU-accelerated inference for sub-second responses.',
              },
              {
                icon: <Cpu className="w-6 h-6 text-purple-600" />,
                title: 'Deep Intelligence',
                desc: 'RAG-powered chat, automated invoice extraction, resume parsing, and multi-language translation at your fingertips.',
              },
              {
                icon: <Layers className="w-6 h-6 text-cyan-600" />,
                title: 'Universal Formats',
                desc: 'Supports 50+ formats including PDF, Word, Excel, JPG, PNG, WEBP, MP3, WAV, MP4, MOV, and direct social URLs.',
              },
            ].map((pillar) => (
              <div
                key={pillar.title}
                className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs hover:shadow-md transition-all"
              >
                <div className="w-12 h-12 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center mb-4">
                  {pillar.icon}
                </div>
                <h3 className="font-bold text-slate-900 text-base mb-2">{pillar.title}</h3>
                <p className="text-slate-600 text-xs sm:text-sm leading-relaxed">{pillar.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Tech Stack Banner */}
        <div className="bg-white rounded-2xl p-8 border border-slate-200 shadow-xs text-center">
          <h3 className="text-xl font-bold text-slate-900 mb-2">Built with Modern Architecture</h3>
          <p className="text-slate-600 text-sm max-w-xl mx-auto mb-6">
            FastAPI async backend, React 18 frontend, Whisper AI audio engine, PyMuPDF, and Gemini-grade RAG models.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            {['FastAPI', 'React 18', 'TypeScript', 'Whisper AI', 'PyMuPDF', 'FFmpeg', 'TailwindCSS', 'PostgreSQL'].map((t) => (
              <span key={t} className="px-3 py-1 rounded-lg text-xs font-mono bg-slate-100 text-slate-700 border border-slate-200">
                {t}
              </span>
            ))}
          </div>
        </div>

        {/* Legal & Policies */}
        <div className="bg-white rounded-2xl p-8 border border-slate-200 shadow-xs">
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 text-center mb-8">
            Legal, Privacy & <span className="gradient-text">Copyright</span>
          </h2>
          <div className="grid sm:grid-cols-3 gap-6">
            <div className="bg-slate-50 p-6 rounded-xl border border-slate-100">
              <h3 className="font-bold text-slate-900 mb-3 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-blue-600" /> Privacy Policy
              </h3>
              <p className="text-slate-600 text-sm leading-relaxed">
                We collect minimal data required for processing. All uploaded files are encrypted during transit and automatically permanently deleted within 24 hours. We do not sell or share your data with third parties.
              </p>
            </div>
            <div className="bg-slate-50 p-6 rounded-xl border border-slate-100">
              <h3 className="font-bold text-slate-900 mb-3 flex items-center gap-2">
                <Key className="w-5 h-5 text-emerald-600" /> User Rights
              </h3>
              <p className="text-slate-600 text-sm leading-relaxed">
                You retain full ownership of all documents you process through ConvertXAI. You have the right to request immediate deletion of your account and associated data at any time.
              </p>
            </div>
            <div className="bg-slate-50 p-6 rounded-xl border border-slate-100">
              <h3 className="font-bold text-slate-900 mb-3 flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-purple-600" /> Copyright
              </h3>
              <p className="text-slate-600 text-sm leading-relaxed">
                &copy; {new Date().getFullYear()} ConvertXAI. All rights reserved. The platform, its original content, features, and functionality are owned by ConvertXAI and are protected by international copyright laws.
              </p>
            </div>
          </div>

          {/* Document Download Section */}
          <div className="mt-10 pt-8 border-t border-slate-200 dark:border-slate-800">
            <div className="bg-gradient-to-r from-blue-50 to-indigo-50/50 dark:from-slate-900 dark:to-slate-800/80 rounded-xl p-6 sm:p-8 border border-blue-100 dark:border-slate-700 flex flex-col md:flex-row items-center gap-6">
              <div className="w-16 h-16 bg-blue-600 rounded-2xl flex items-center justify-center flex-shrink-0 shadow-md shadow-blue-500/20">
                <FileText className="w-8 h-8 text-white" />
              </div>
              <div className="flex-1 text-center md:text-left">
                <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">Company Profile, Policies and Regulations</h3>
                <p className="text-slate-600 dark:text-slate-300 text-sm mb-4 leading-relaxed max-w-3xl">
                  Our complete official document (Version 2.0) covers everything you need to know about our operational limits, data protection framework, AI usage rules, intellectual property rights, and user responsibilities.
                </p>
                <div className="flex flex-wrap items-center justify-center md:justify-start gap-4 text-xs font-semibold text-slate-700 dark:text-slate-300 mb-6">
                  <span className="flex items-center gap-1.5"><ShieldCheck className="w-4 h-4 text-emerald-500" /> Zero-Retention Privacy</span>
                  <span className="flex items-center gap-1.5"><Key className="w-4 h-4 text-blue-500" /> User Ownership</span>
                  <span className="flex items-center gap-1.5"><Cpu className="w-4 h-4 text-purple-500" /> Transparent AI</span>
                </div>
                <a
                  href="/convertxai_AI_Company_Profile_Policies.pdf"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary inline-flex items-center gap-2 text-sm px-6 py-2.5 shadow-md shadow-blue-500/20 hover:scale-105 transition-transform"
                >
                  View & Download PDF
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom CTA */}
        <div className="flex flex-wrap items-center justify-center gap-4 pt-4">
          <Link
            to="/tools"
            className="btn-primary inline-flex items-center gap-2 text-base px-8 py-3.5 shadow-glow"
          >
            Explore All Tools
          </Link>
          <Link
            to="/careers"
            className="btn-secondary inline-flex items-center gap-2 text-base px-7 py-3.5"
          >
            Explore Careers
          </Link>
        </div>
      </div>
    </div>
  );
};

export default AboutPage;
