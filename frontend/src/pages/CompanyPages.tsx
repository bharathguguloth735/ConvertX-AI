import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'react-router-dom';
import {
  Zap,
  Check,
  Sparkles,
  ArrowRight,
  ExternalLink,
  FileText,
  Mail,
  Clock,
  Send,
  Loader2,
  Copy,
  Terminal,
  BookOpen,
  Lock,
  Cpu,
  Layers,
  Activity,
  CheckCircle2,
  Key,
  Trash2,
  ShieldCheck,
  Plus,
  RefreshCw,
  GraduationCap,
  Crown,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useQuery } from '@tanstack/react-query';
import apiClient from '@/api/client';
import { SUBSCRIPTION_PLANS } from '@/utils/tools';
import { useAuthStore } from '@/store/authStore';
import { PaymentModal, PaymentPlan } from '@/components/payment/PaymentModal';
import { WelcomeProPrompt } from '@/components/payment/WelcomeProPrompt';
import { StudentProgramModal } from '@/components/student/StudentProgramModal';

// ─── ABOUT PAGE ───────────────────────────────────────────────────────────────

export const AboutPage: React.FC = () => {
  return (
    <div className="min-h-screen pt-28 pb-20 px-4 sm:px-6 relative z-10">
      <div className="max-w-5xl mx-auto space-y-16">
        {/* Hero */}
        <div className="text-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 mb-4 shadow-xs">
            <Sparkles className="w-3.5 h-3.5 text-blue-600" />
            <span>The All-In-One Document Platform</span>
          </div>
          <h1 className="text-4xl sm:text-6xl font-black text-slate-900 tracking-tight mb-4 leading-tight">
            About <span className="gradient-text">DocuFlow AI</span>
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
            DocuFlow AI brings PDF manipulation, audio/video encoding, OCR extraction, and generative AI under one unified, lightning-fast workspace. We treat documents not just as static files, but as rich data waiting to be queried, summarized, translated, and automated.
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
            FastAPI async backend, React 18 frontend, Whisper AI audio engine, Tesseract OCR, PyMuPDF, and Gemini-grade RAG models.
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
                You retain full ownership of all documents you process through DocuFlow AI. You have the right to request immediate deletion of your account and associated data at any time.
              </p>
            </div>
            <div className="bg-slate-50 p-6 rounded-xl border border-slate-100">
              <h3 className="font-bold text-slate-900 mb-3 flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-purple-600" /> Copyright
              </h3>
              <p className="text-slate-600 text-sm leading-relaxed">
                &copy; {new Date().getFullYear()} DocuFlow AI. All rights reserved. The platform, its original content, features, and functionality are owned by DocuFlow AI and are protected by international copyright laws.
              </p>
            </div>
          </div>

          {/* Document Download Section */}
          <div className="mt-10 pt-8 border-t border-slate-200">
            <div className="bg-gradient-to-r from-blue-50 to-indigo-50/50 rounded-xl p-6 sm:p-8 border border-blue-100 flex flex-col md:flex-row items-center gap-6">
              <div className="w-16 h-16 bg-blue-600 rounded-2xl flex items-center justify-center flex-shrink-0 shadow-md shadow-blue-500/20">
                <FileText className="w-8 h-8 text-white" />
              </div>
              <div className="flex-1 text-center md:text-left">
                <h3 className="text-xl font-bold text-slate-900 mb-2">Company Profile, Policies and Regulations</h3>
                <p className="text-slate-600 text-sm mb-4 leading-relaxed max-w-3xl">
                  Our complete official document (Version 2.0) covers everything you need to know about our operational limits, data protection framework, AI usage rules, intellectual property rights, and user responsibilities.
                </p>
                <div className="flex flex-wrap items-center justify-center md:justify-start gap-4 text-xs font-semibold text-slate-700 mb-6">
                  <span className="flex items-center gap-1.5"><ShieldCheck className="w-4 h-4 text-emerald-500"/> Zero-Retention Privacy</span>
                  <span className="flex items-center gap-1.5"><Key className="w-4 h-4 text-blue-500"/> User Ownership</span>
                  <span className="flex items-center gap-1.5"><Cpu className="w-4 h-4 text-purple-500"/> Transparent AI</span>
                </div>
                <a
                  href="/DocuFlow_AI_Company_Profile_Policies.pdf"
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
        <div className="text-center pt-4">
          <Link
            to="/tools"
            className="btn-primary inline-flex items-center gap-2 text-base px-8 py-3.5 shadow-glow"
          >
            <Sparkles className="w-5 h-5" /> Explore All Tools
          </Link>
        </div>
      </div>
    </div>
  );
};

// ─── BLOG PAGE ────────────────────────────────────────────────────────────────

interface BlogPost {
  id: string;
  title: string;
  category: string;
  readTime: string;
  date: string;
  snippet: string;
  content: string[];
}

const BLOG_POSTS: BlogPost[] = [
  {
    id: 'rag-document-chat',
    title: 'How RAG & Vector Embeddings Enable Accurate Document Chat',
    category: 'AI & Engineering',
    readTime: '4 min read',
    date: 'Sep 2026',
    snippet: 'Exploring how chunking strategies, semantic indexing, and grounded retrieval eliminate hallucinations when chatting with multi-page legal and financial PDFs.',
    content: [
      'Retrieval-Augmented Generation (RAG) is transforming how professionals interact with dense documents. Unlike standard generative models that attempt to absorb entire PDF files into memory, RAG splits documents into overlapping semantic chunks and scores them against user queries.',
      'At DocuFlow AI, our chunking pipeline preserves table boundaries, headings, and page coordinates so citations can pinpoint the exact page and paragraph where answers originate.',
      'This hybrid approach guarantees verifiable answers without model hallucination, making it dependable for audited financial reports and contracts.',
    ],
  },
  {
    id: 'zero-retention-security',
    title: 'Designing Zero-Retention File Pipelines for Enterprise Security',
    category: 'Security',
    readTime: '3 min read',
    date: 'Aug 2026',
    snippet: 'Why privacy is non-negotiable in document processing: encrypting temporary files, strict memory isolation, and automated 24-hour purge queues.',
    content: [
      'When processing invoices containing confidential customer lists or proprietary resumes with contact details, trust is paramount.',
      'DocuFlow AI implements a zero-retention policy. Temporary upload directories are isolated per session, files are stored with randomly generated cryptographic tokens, and automated cleanup daemons purge expired files after 24 hours.',
      'Furthermore, local-first processing pipelines ensure files never leave the regional cluster without explicit user consent.',
    ],
  },
  {
    id: 'high-speed-media-processing',
    title: 'Optimizing Media Transcoding with FFmpeg and Asynchronous Queues',
    category: 'Architecture',
    readTime: '5 min read',
    date: 'Jul 2026',
    snippet: 'How we achieve instantaneous video trimming, audio conversions, and MP3 extraction in the browser and cloud.',
    content: [
      'Media conversion has traditionally been resource-heavy. By combining FastAPI async I/O with optimized FFmpeg stream copy pipelines, audio tracks can be stripped from 4K videos in under two seconds.',
      'When re-encoding is not strictly needed (e.g. cutting MP4 clips on keyframes), we pass streams through without recompression, yielding zero quality loss and immediate results.',
    ],
  },
  {
    id: 'ocr-document-extraction',
    title: 'Extracting High-Fidelity Text from Degraded Document Scans with AI OCR',
    category: 'Tutorial',
    readTime: '4 min read',
    date: 'Jun 2026',
    snippet: 'Enhancing skewed, low-contrast, and multi-lingual scans before running OCR to achieve 99%+ character accuracy across 8 Indian languages.',
    content: [
      'Standard OCR engines struggle with mobile camera photos of paper documents. We implement pre-processing filters including adaptive binarization, skew correction, and morphological noise removal.',
      'This pre-pass dramatically improves recognition rates for Indian scripts including Hindi, Tamil, Telugu, and Kannada before the text is parsed into structured formats.',
    ],
  },
  {
    id: 'privacy-policy',
    title: 'Privacy Policy: How We Protect Your Data',
    category: 'Legal',
    readTime: '5 min read',
    date: 'Sep 2026',
    snippet: 'Read our comprehensive privacy policy detailing data collection, encryption, and our strict 24-hour zero-retention guarantee.',
    content: [
      'At DocuFlow AI, your privacy is our top priority. We believe that your documents belong to you, and our role is strictly to facilitate the processing and transformation of your data securely.',
      'All files uploaded to our platform are transmitted via HTTPS with TLS 1.3 encryption. Once processed, your files are stored in a secure, isolated temporary storage volume.',
      'Our systems are designed with a strict zero-retention architecture. An automated cron job permanently deletes all user files 24 hours after they are uploaded. We do not use your documents to train our AI models without explicit consent.',
      'If you have any questions regarding our data handling practices, please contact our privacy team.'
    ],
  },
  {
    id: 'user-rights',
    title: 'Terms of Service & User Rights',
    category: 'Legal',
    readTime: '6 min read',
    date: 'Aug 2026',
    snippet: 'Understand your rights as a user of DocuFlow AI, including data ownership, account management, and acceptable use.',
    content: [
      'By using DocuFlow AI, you agree to our Terms of Service. These terms are designed to ensure a safe and reliable environment for all users.',
      'You retain all intellectual property rights to the documents you upload. We claim no ownership over your content. You are responsible for ensuring you have the right to process the documents you upload.',
      'You have the right to export your account data and request account deletion at any time from your dashboard settings. Upon deletion, all your subscription details and metadata are permanently removed from our databases.',
      'We reserve the right to suspend accounts that abuse our API rate limits or attempt to bypass our security protocols.'
    ],
  },
  {
    id: 'copyright-notice',
    title: 'Copyright and Intellectual Property',
    category: 'Legal',
    readTime: '3 min read',
    date: 'Jul 2026',
    snippet: 'Information regarding the copyright of our platform, logo, and intellectual property rights.',
    content: [
      'The DocuFlow AI platform, including its software, UI design, logo, and original content, is protected by copyright and intellectual property laws.',
      'Users are not permitted to reverse-engineer our backend APIs or scrape our frontend interfaces for commercial reproduction.',
      'If you believe that your copyrighted work has been improperly processed or hosted on our platform, please submit a DMCA takedown request to our legal department.',
      'For enterprise licensing or white-labeling our technology, please contact our enterprise sales team.'
    ],
  },
];

export const BlogPage: React.FC = () => {
  const [selectedPost, setSelectedPost] = useState<BlogPost | null>(null);

  return (
    <div className="min-h-screen pt-28 pb-20 px-4 sm:px-6 relative z-30">
      <div className="max-w-5xl mx-auto space-y-12">
        {/* Hero */}
        <div className="text-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold text-accent-700 bg-accent-50 border border-accent-200 mb-4 shadow-xs">
            <BookOpen className="w-3.5 h-3.5 text-accent-600" />
            <span>Engineering & Product Insights</span>
          </div>
          <h1 className="text-4xl sm:text-6xl font-black text-slate-900 tracking-tight mb-4">
            DocuFlow AI <span className="gradient-text">Blog</span>
          </h1>
          <p className="text-slate-600 text-base sm:text-lg max-w-xl mx-auto leading-relaxed font-medium">
            Deep dives into AI document analysis, media processing, privacy architectures, and performance engineering.
          </p>
        </div>

        {/* Post Grid */}
        <div className="grid md:grid-cols-2 gap-6">
          {BLOG_POSTS.map((post) => (
            <div
              key={post.id}
              className="glass-card rounded-2xl p-6 border border-slate-200 hover:border-brand-400/80 transition-all flex flex-col justify-between cursor-pointer group bg-white/95 shadow-md hover:shadow-lg"
              onClick={() => setSelectedPost(post)}
            >
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500 mb-3">
                  <span className="px-2.5 py-1 rounded-md bg-brand-50 border border-brand-200 font-bold text-brand-700">
                    {post.category}
                  </span>
                  <div className="flex items-center gap-2 text-slate-500 font-mono text-xs">
                    <span>{post.date}</span>
                    <span>•</span>
                    <span>{post.readTime}</span>
                  </div>
                </div>
                <h3 className="text-lg sm:text-xl font-bold text-slate-900 mb-3 group-hover:text-brand-600 transition-colors leading-snug">
                  {post.title}
                </h3>
                <p className="text-slate-600 text-sm leading-relaxed mb-6">
                  {post.snippet}
                </p>
              </div>

              <div className="flex items-center text-xs font-bold text-brand-600 group-hover:translate-x-1 transition-transform">
                Read Article <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
              </div>
            </div>
          ))}
        </div>

        {/* Reader Modal */}
        <AnimatePresence>
          {selectedPost && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4"
              onClick={() => setSelectedPost(null)}
            >
              <motion.div
                initial={{ scale: 0.95, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.95, y: 20 }}
                className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 sm:p-8 shadow-2xl relative"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between text-xs text-slate-500 mb-4 pb-3 border-b border-slate-200">
                  <span className="px-2.5 py-1 rounded-md bg-brand-50 text-brand-700 font-bold border border-brand-200">
                    {selectedPost.category}
                  </span>
                  <div className="flex items-center gap-3">
                    <span>{selectedPost.readTime}</span>
                    <button
                      onClick={() => setSelectedPost(null)}
                      className="text-slate-400 hover:text-slate-700 text-lg font-bold"
                    >
                      ✕
                    </button>
                  </div>
                </div>

                <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mb-6 leading-tight">
                  {selectedPost.title}
                </h2>

                <div className="space-y-4 text-slate-700 text-sm sm:text-base leading-relaxed">
                  {selectedPost.content.map((p, idx) => (
                    <p key={idx}>{p}</p>
                  ))}
                </div>

                <div className="mt-8 pt-6 border-t border-slate-200 flex justify-end">
                  <button
                    onClick={() => setSelectedPost(null)}
                    className="btn-secondary text-sm py-2 px-4 shadow-xs"
                  >
                    Close Article
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

// ─── PRICING PAGE ─────────────────────────────────────────────────────────────

export const PricingPage: React.FC = () => {
  const { user } = useAuthStore();
  const [selectedPlan, setSelectedPlan] = useState<PaymentPlan | null>(null);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isStudentModalOpen, setIsStudentModalOpen] = useState(false);
  const [welcomePromptData, setWelcomePromptData] = useState<any>(null);

  // Fetch student verification status
  const { data: studentStatus, refetch: refetchStudentStatus } = useQuery({
    queryKey: ['student-status'],
    queryFn: async () => {
      try {
        const { data } = await apiClient.get('/student/status');
        return data;
      } catch {
        return { verified: false, is_eligible_for_9_rupees: false };
      }
    },
    enabled: !!user,
  });

  const activePlan = (user?.plan || localStorage.getItem('docuflow_active_plan') || 'free').toLowerCase();

  const handlePlanClick = (plan: any) => {
    if (plan.id === 'free') {
      toast.success('You already have access to the Free tier!');
      return;
    }
    if (plan.id === 'student') {
      if (studentStatus?.is_eligible_for_9_rupees) {
        setSelectedPlan({ ...plan, price: 9 });
        setIsPaymentModalOpen(true);
      } else {
        setIsStudentModalOpen(true);
      }
      return;
    }
    setSelectedPlan(plan);
    setIsPaymentModalOpen(true);
  };

  const handlePaymentSuccess = (transactionData: any) => {
    setWelcomePromptData(transactionData);
  };

  return (
    <div className="min-h-screen pt-28 pb-20 px-4 sm:px-6 relative z-10">
      <div className="max-w-6xl mx-auto space-y-16">
        {/* Header */}
        <div className="text-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 mb-4 shadow-xs">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>Clear, Transparent Pricing</span>
          </div>
          <h1 className="text-4xl sm:text-6xl font-black text-slate-900 tracking-tight mb-4">
            Plans for Every <span className="bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 bg-clip-text text-transparent">Workflow</span>
          </h1>
          <p className="text-slate-600 text-base sm:text-lg max-w-xl mx-auto leading-relaxed font-medium">
            Start completely free with zero credit card required. Upgrade as your file processing requirements scale.
          </p>
        </div>

        {/* Student Program Promo Banner */}
        <div className="relative overflow-hidden rounded-3xl p-6 sm:p-8 bg-gradient-to-r from-amber-500/10 via-brand-500/10 to-purple-500/10 border border-amber-300 bg-white/90 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-full text-[11px] font-black uppercase bg-amber-100 text-amber-800 border border-amber-300 flex items-center gap-1 shadow-xs">
                  <GraduationCap className="w-3.5 h-3.5 text-amber-600" />
                  Special Student Program
                </span>
                <span className="text-xs font-bold text-emerald-700 bg-emerald-100 border border-emerald-300 px-2.5 py-0.5 rounded-full flex items-center gap-1 shadow-xs">
                  <Sparkles className="w-3 h-3 text-emerald-600" />
                  Flat ₹9 / Month
                </span>
              </div>
              <h3 className="text-xl sm:text-2xl font-black text-slate-900">
                Are you a <span className="text-amber-600">College</span> or <span className="text-blue-600">University</span> Student?
              </h3>
              <p className="text-slate-700 text-xs sm:text-sm max-w-xl font-medium leading-relaxed">
                Unlock 100 high-speed conversions, 50 AI Document requests, and full Pro tool capabilities for just <strong className="text-amber-700 font-bold bg-amber-100 px-1.5 py-0.5 rounded">₹9/month</strong>. Upload your student card for instant AI OCR verification.
              </p>
            </div>
            <button
              onClick={() => {
                if (studentStatus?.is_eligible_for_9_rupees) {
                  handlePlanClick({ ...SUBSCRIPTION_PLANS.find((p) => p.id === 'student'), price: 9 });
                } else {
                  setIsStudentModalOpen(true);
                }
              }}
              className="py-3.5 px-6 rounded-2xl font-bold text-xs sm:text-sm shadow-md flex items-center justify-center gap-2 whitespace-nowrap bg-gradient-to-r from-amber-500 to-blue-600 text-white hover:opacity-95 transition-transform active:scale-95"
            >
              <GraduationCap className="w-4 h-4 text-white" />
              <span>
                {studentStatus?.is_eligible_for_9_rupees ? 'Claim ₹9 Student Plan' : 'Verify ID for ₹9 Plan'}
              </span>
            </button>
          </div>
        </div>

        {/* Pricing Cards */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {SUBSCRIPTION_PLANS.map((plan) => {
            const isCurrent = plan.id === activePlan;
            const isStudent = plan.id === 'student';
            const isStudentEligible = isStudent && studentStatus?.is_eligible_for_9_rupees;

            const planTheme = {
              free: {
                titleColor: 'text-slate-900',
                priceColor: 'text-slate-900',
                border: 'border-slate-200 bg-white hover:border-slate-300',
              },
              student: {
                titleColor: 'text-amber-600',
                priceColor: 'text-amber-600',
                border: 'border-amber-300 ring-2 ring-amber-400/20 bg-amber-50/15 hover:border-amber-400',
              },
              pro: {
                titleColor: 'text-blue-600',
                priceColor: 'text-blue-600',
                border: 'border-blue-500 ring-2 ring-blue-500/20 bg-blue-50/10 shadow-md',
              },
              business: {
                titleColor: 'text-purple-600',
                priceColor: 'text-purple-600',
                border: 'border-slate-200 bg-white hover:border-purple-300',
              },
            }[plan.id as 'free' | 'student' | 'pro' | 'business'] || {
              titleColor: 'text-slate-900',
              priceColor: 'text-slate-900',
              border: 'border-slate-200 bg-white',
            };

            return (
              <div
                key={plan.id}
                className={`relative rounded-2xl p-6 flex flex-col justify-between transition-all border ${planTheme.border} ${
                  isCurrent ? 'ring-2 ring-emerald-500 bg-emerald-50/20' : ''
                }`}
              >
                {plan.id === 'pro' && !isCurrent && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs font-black uppercase px-3.5 py-1 rounded-full shadow-sm tracking-wider">
                    Most Popular
                  </div>
                )}
                {isStudent && !isCurrent && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 text-xs font-black uppercase px-3 py-1 rounded-full shadow-md flex items-center gap-1">
                    <GraduationCap className="w-3.5 h-3.5" />
                    {isStudentEligible ? 'ID Verified (₹9)' : '₹9 with Student ID'}
                  </div>
                )}
                {isCurrent && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-emerald-600 text-white text-xs font-black px-3.5 py-1 rounded-full shadow-md tracking-wide">
                    Current Active Plan
                  </div>
                )}
                <div>
                  <h3 className={`font-black text-xl mb-1 flex items-center gap-1.5 ${planTheme.titleColor}`}>
                    {plan.name}
                    {isStudent && <GraduationCap className="w-5 h-5 text-amber-500" />}
                    {plan.id === 'pro' && <Crown className="w-4 h-4 text-amber-500" />}
                  </h3>
                  <div className="mb-4">
                    {isStudent ? (
                      <div>
                        <div className="flex items-baseline gap-2">
                          <span className="text-3xl font-black text-amber-600">₹9</span>
                          <span className="text-slate-400 line-through text-sm font-semibold">₹99</span>
                          <span className="text-slate-500 text-sm font-medium ml-1">/month</span>
                        </div>
                        <p className="text-[11px] text-amber-700 font-semibold mt-1">
                          {isStudentEligible ? '✓ Student ID verified rate' : 'Special rate with valid Student ID card'}
                        </p>
                      </div>
                    ) : (
                      <div>
                        <span className={`text-3xl font-black ${planTheme.priceColor}`}>
                          {plan.price === 0 ? 'Free' : `₹${plan.price}`}
                        </span>
                        {plan.price > 0 && <span className="text-slate-500 text-sm font-medium ml-1">/month</span>}
                      </div>
                    )}
                  </div>
                  <ul className="space-y-2.5 mb-6">
                    {plan.features.map((f) => (
                      <li
                        key={f.label}
                        className={`flex items-start gap-2 text-xs sm:text-sm font-medium ${
                          f.included ? 'text-slate-700' : 'text-slate-400 line-through'
                        }`}
                      >
                        <Check
                          className={`w-4 h-4 flex-shrink-0 mt-0.5 ${
                            f.included ? 'text-emerald-600 font-bold' : 'text-slate-300'
                          }`}
                        />
                        <span>{f.label}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  {isCurrent ? (
                    <div className="text-center py-2.5 rounded-xl bg-emerald-100 border border-emerald-300 text-emerald-800 font-bold text-sm">
                      Current Plan
                    </div>
                  ) : isStudent ? (
                    <button
                      onClick={() => handlePlanClick(plan)}
                      className="w-full py-2.5 rounded-xl font-bold text-sm transition-all bg-gradient-to-r from-amber-500 to-orange-500 hover:opacity-90 text-white shadow-md flex items-center justify-center gap-2 active:scale-95"
                    >
                      <GraduationCap className="w-4 h-4" />
                      <span>{isStudentEligible ? 'Claim for ₹9' : 'Verify ID for ₹9'}</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => handlePlanClick(plan)}
                      className={`w-full block text-center py-2.5 rounded-xl font-bold text-sm transition-all duration-200 active:scale-95 ${
                        plan.id === 'pro'
                          ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-500/20'
                          : 'btn-secondary text-slate-800 font-semibold'
                      }`}
                    >
                      {plan.price === 0 ? 'Get Started Free' : `Choose ${plan.name}`}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Payment Gateway Modal */}
        {selectedPlan && (
          <PaymentModal
            isOpen={isPaymentModalOpen}
            onClose={() => setIsPaymentModalOpen(false)}
            plan={selectedPlan}
            onPaymentSuccess={handlePaymentSuccess}
            onOpenStudentModal={() => setIsStudentModalOpen(true)}
          />
        )}

        {/* Student Program Verification Modal */}
        <StudentProgramModal
          isOpen={isStudentModalOpen}
          onClose={() => setIsStudentModalOpen(false)}
          onVerificationApproved={() => {
            refetchStudentStatus();
          }}
          onProceedToPayment={(studentPlan) => {
            setSelectedPlan(studentPlan);
            setIsPaymentModalOpen(true);
          }}
        />

        {/* Welcome to DocuFlow AI Prompt */}
        {welcomePromptData && (
          <WelcomeProPrompt
            isOpen={!!welcomePromptData}
            onClose={() => setWelcomePromptData(null)}
            transactionData={welcomePromptData}
          />
        )}

        {/* Feature Matrix */}
        <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-sm">
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 mb-6 text-center">
            Detailed Plan Comparison
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600">
                  <th className="pb-3 font-bold text-slate-900">Feature</th>
                  <th className="pb-3 font-bold text-center text-slate-700">Free</th>
                  <th className="pb-3 font-bold text-center text-amber-600">Student</th>
                  <th className="pb-3 font-bold text-center text-blue-600">Pro</th>
                  <th className="pb-3 font-bold text-center text-purple-600">Business</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                <tr>
                  <td className="py-3.5 font-bold text-slate-900">Monthly Conversions</td>
                  <td className="py-3.5 text-center font-medium text-slate-600">10</td>
                  <td className="py-3.5 text-center font-semibold text-amber-600">100</td>
                  <td className="py-3.5 text-center text-blue-600 font-bold bg-blue-50/50 rounded-lg">1,000</td>
                  <td className="py-3.5 text-center font-semibold text-purple-600">Unlimited</td>
                </tr>
                <tr>
                  <td className="py-3.5 font-bold text-slate-900">Cloud Storage</td>
                  <td className="py-3.5 text-center font-medium text-slate-600">500 MB</td>
                  <td className="py-3.5 text-center font-semibold text-amber-600">5 GB</td>
                  <td className="py-3.5 text-center text-blue-600 font-bold bg-blue-50/50 rounded-lg">25 GB</td>
                  <td className="py-3.5 text-center font-semibold text-purple-600">100 GB</td>
                </tr>
                <tr>
                  <td className="py-3.5 font-bold text-slate-900">Max File Size</td>
                  <td className="py-3.5 text-center font-medium text-slate-600">10 MB</td>
                  <td className="py-3.5 text-center font-semibold text-amber-600">50 MB</td>
                  <td className="py-3.5 text-center text-blue-600 font-bold bg-blue-50/50 rounded-lg">200 MB</td>
                  <td className="py-3.5 text-center font-semibold text-purple-600">500 MB</td>
                </tr>
                <tr>
                  <td className="py-3.5 font-bold text-slate-900">AI Requests / mo</td>
                  <td className="py-3.5 text-center text-slate-300 font-bold">—</td>
                  <td className="py-3.5 text-center font-semibold text-amber-600">50</td>
                  <td className="py-3.5 text-center text-blue-600 font-bold bg-blue-50/50 rounded-lg">500</td>
                  <td className="py-3.5 text-center font-semibold text-purple-600">Unlimited</td>
                </tr>
                <tr>
                  <td className="py-3.5 font-bold text-slate-900">Batch Zip Processing</td>
                  <td className="py-3.5 text-center text-slate-300 font-bold">—</td>
                  <td className="py-3.5 text-center text-emerald-600 font-bold text-base">✓</td>
                  <td className="py-3.5 text-center text-emerald-600 font-bold text-base bg-blue-50/50 rounded-lg">✓</td>
                  <td className="py-3.5 text-center text-emerald-600 font-bold text-base">✓</td>
                </tr>
                <tr>
                  <td className="py-3.5 font-bold text-slate-900">REST API Access</td>
                  <td className="py-3.5 text-center text-slate-300 font-bold">—</td>
                  <td className="py-3.5 text-center text-slate-300 font-bold">—</td>
                  <td className="py-3.5 text-center text-emerald-600 font-bold text-base bg-blue-50/50 rounded-lg">✓</td>
                  <td className="py-3.5 text-center text-emerald-600 font-bold text-base">✓</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

// ─── CONTACT PAGE ─────────────────────────────────────────────────────────────

export const ContactPage: React.FC = () => {
  const [form, setForm] = useState({
    name: '',
    email: '',
    subject: 'support',
    message: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name || !form.email || !form.message) {
      toast.error('Please fill in all required fields.');
      return;
    }
    setSubmitting(true);
    setTimeout(() => {
      setSubmitting(false);
      setSubmitted(true);
      toast.success('Message sent! Our support team will get back to you within 2 hours.');
    }, 1000);
  };

  return (
    <div className="min-h-screen pt-28 pb-20 px-4 sm:px-6 relative z-10">
      <div className="max-w-4xl mx-auto space-y-12">
        {/* Header */}
        <div className="text-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 mb-4 shadow-xs">
            <Mail className="w-3.5 h-3.5 text-blue-600" />
            <span>24/7 Global Support</span>
          </div>
          <h1 className="text-4xl sm:text-6xl font-black text-slate-900 tracking-tight mb-4">
            Get in <span className="gradient-text">Touch</span>
          </h1>
          <p className="text-slate-600 text-base sm:text-lg max-w-xl mx-auto leading-relaxed font-medium">
            Have a question about DocuFlow AI, need high-volume enterprise billing, or want to report an issue? We're here to help.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-8">
          {/* Info Column */}
          <div className="space-y-6">
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
                  <Mail className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[11px] text-slate-500 uppercase font-semibold">Email Us</p>
                  <p className="text-sm font-bold text-slate-900">support@docuflow.ai</p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[11px] text-slate-500 uppercase font-semibold">Response Time</p>
                  <p className="text-sm font-bold text-slate-900">&lt; 2 Hours Average</p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-purple-50 border border-purple-200 flex items-center justify-center text-purple-600">
                  <Activity className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[11px] text-slate-500 uppercase font-semibold">Service Status</p>
                  <p className="text-sm font-bold text-emerald-600">99.99% Operational</p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm text-xs text-slate-600 space-y-2">
              <p className="font-bold text-slate-900">Enterprise & Custom Workflows</p>
              <p className="leading-relaxed">For custom volume deployments, dedicated VPC installations, or custom OCR model training, contact our sales engineering desk at enterprise@docuflow.ai.</p>
            </div>
          </div>

          {/* Form Column */}
          <div className="md:col-span-2">
            <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-sm">
              {submitted ? (
                <div className="text-center py-12 space-y-4">
                  <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center mx-auto shadow-xs">
                    <Check className="w-8 h-8" />
                  </div>
                  <h3 className="text-2xl font-bold text-slate-900">Thank you for reaching out!</h3>
                  <p className="text-slate-600 text-sm max-w-md mx-auto font-medium">
                    Your message has been dispatched to our engineering team. We typically respond within two hours.
                  </p>
                  <button
                    onClick={() => {
                      setSubmitted(false);
                      setForm({ name: '', email: '', subject: 'support', message: '' });
                    }}
                    className="btn-secondary text-sm py-2 px-5 mt-4"
                  >
                    Send Another Message
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                        Your Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={form.name}
                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                        placeholder="John Doe"
                        className="w-full bg-slate-50/80 border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 outline-none transition-all shadow-2xs font-medium"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                        Email Address *
                      </label>
                      <input
                        type="email"
                        required
                        value={form.email}
                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                        placeholder="john@company.com"
                        className="w-full bg-slate-50/80 border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 outline-none transition-all shadow-2xs font-medium"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Inquiry Type
                    </label>
                    <select
                      value={form.subject}
                      onChange={(e) => setForm({ ...form, subject: e.target.value })}
                      className="w-full bg-slate-50/80 border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 outline-none transition-all shadow-2xs font-medium"
                    >
                      <option value="support">Technical Support & Troubleshooting</option>
                      <option value="enterprise">Enterprise Sales & Custom Quotas</option>
                      <option value="billing">Subscription & Billing Questions</option>
                      <option value="feedback">Product Feedback & Tool Requests</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Message *
                    </label>
                    <textarea
                      required
                      rows={5}
                      value={form.message}
                      onChange={(e) => setForm({ ...form, message: e.target.value })}
                      placeholder="Describe your question, request, or issue in detail..."
                      className="w-full bg-slate-50/80 border border-slate-200 rounded-xl px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 outline-none transition-all shadow-2xs leading-relaxed resize-none font-medium"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn-primary w-full flex items-center justify-center gap-2 py-3 text-sm font-semibold shadow-md"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Sending message...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        <span>Submit Message</span>
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// ─── API DOCS & DEVELOPER HUB PAGE ──────────────────────────────────────────

interface ApiKeyItem {
  id: string;
  name: string;
  key_prefix: string;
  rate_limit_per_min: number;
  is_active: boolean;
  created_at: string;
  last_used_at: string | null;
}

export const ApiDocsPage: React.FC = () => {
  const { isAuthenticated } = useAuthStore();
  const [activeTab, setActiveTab] = useState<'curl' | 'python' | 'javascript' | 'webhooks'>('curl');
  const [activeSnippetCategory, setActiveSnippetCategory] = useState<'v1_convert' | 'batch' | 'signature' | 'redact'>('v1_convert');

  // API Key Management State
  const [apiKeys, setApiKeys] = useState<ApiKeyItem[]>([]);
  const [isLoadingKeys, setIsLoadingKeys] = useState<boolean>(false);
  const [newKeyName, setNewKeyName] = useState<string>('');
  const [isCreatingKey, setIsCreatingKey] = useState<boolean>(false);
  const [newlyCreatedKey, setNewlyCreatedKey] = useState<{ name: string; full_key: string } | null>(null);

  useEffect(() => {
    if (isAuthenticated) {
      loadApiKeys();
    }
  }, [isAuthenticated]);

  const loadApiKeys = async () => {
    setIsLoadingKeys(true);
    try {
      const res = await apiClient.get('/developer/api-keys');
      setApiKeys(res.data || []);
    } catch (err) {
      // User might be guest or offline
    } finally {
      setIsLoadingKeys(false);
    }
  };

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyName.trim()) {
      toast.error('Please enter a descriptive name for your API key.');
      return;
    }

    setIsCreatingKey(true);
    try {
      const res = await apiClient.post('/developer/api-keys', { name: newKeyName.trim() });
      setNewlyCreatedKey({
        name: res.data.name,
        full_key: res.data.full_key,
      });
      setNewKeyName('');
      toast.success('API key generated successfully!');
      loadApiKeys();
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Failed to generate API key.');
    } finally {
      setIsCreatingKey(false);
    }
  };

  const handleRevokeKey = async (keyId: string) => {
    if (!confirm('Are you sure you want to revoke this API key? Any applications using it will immediately lose access.')) {
      return;
    }
    try {
      await apiClient.delete(`/developer/api-keys/${keyId}`);
      toast.success('API key revoked.');
      setApiKeys((prev) => prev.filter((k) => k.id !== keyId));
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Failed to revoke API key.');
    }
  };

  const codeSnippets: Record<string, Record<string, string>> = {
    v1_convert: {
      curl: `# 🚀 Convert PDF to DOCX using DocuFlow Developer API
curl -X POST "http://localhost:8000/api/v1/convert" \\
  -H "X-API-Key: df_live_your_secret_key_here" \\
  -F "file=@financial_report.pdf" \\
  -F "operation=pdf_to_docx" \\
  -o "financial_report.docx"`,

      python: `import requests

# 🚀 Universal Convert via Python SDK
url = "http://localhost:8000/api/v1/convert"
headers = {"X-API-Key": "df_live_your_secret_key_here"}

with open("quarterly_report.pdf", "rb") as f:
    files = {"file": f}
    data = {"operation": "pdf_to_docx"}
    response = requests.post(url, headers=headers, files=files, data=data)

if response.status_code == 200:
    with open("converted.docx", "wb") as out:
        out.write(response.content)
    print("Document successfully converted and saved!")
else:
    print(f"Error {response.status_code}: {response.text}")`,

      javascript: `import axios from 'axios';
import fs from 'fs';
import FormData from 'form-data';

// 🚀 Universal Convert via Node.js
async function convertDocument() {
  const form = new FormData();
  form.append('file', fs.createReadStream('contract.pdf'));
  form.append('operation', 'pdf_to_docx');

  const response = await axios.post('http://localhost:8000/api/v1/convert', form, {
    headers: {
      ...form.getHeaders(),
      'X-API-Key': 'df_live_your_secret_key_here'
    },
    responseType: 'arraybuffer'
  });

  fs.writeFileSync('contract.docx', response.data);
  console.log('Conversion finished!');
}

convertDocument();`,

      webhooks: `# 🔒 Webhook Event Verification (HMAC-SHA256)
# Each incoming webhook from DocuFlow includes an 'X-Signature' header:
# X-Signature: sha256=<computed_hex_digest>

import hmac
import hashlib

def verify_webhook_signature(payload_bytes, signature_header, secret):
    expected = "sha256=" + hmac.new(secret.encode(), payload_bytes, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature_header)`
    },

    batch: {
      curl: `# 📦 Batch Processing Engine (ZIP Archive Export)
curl -X POST "http://localhost:8000/api/batch/convert" \\
  -H "Authorization: Bearer YOUR_AUTH_TOKEN" \\
  -F "files=@file1.pdf" \\
  -F "files=@file2.pdf" \\
  -F "operation=pdf_to_docx"`,

      python: `import requests

# 📦 Convert Multiple Files in Parallel
url = "http://localhost:8000/api/batch/convert"
headers = {"Authorization": "Bearer YOUR_AUTH_TOKEN"}

files = [
    ('files', ('doc1.pdf', open('doc1.pdf', 'rb'), 'application/pdf')),
    ('files', ('doc2.pdf', open('doc2.pdf', 'rb'), 'application/pdf'))
]
data = {'operation': 'pdf_to_docx'}

res = requests.post(url, headers=headers, files=files, data=data)
data = res.json()
print(f"Batch {data['batch_id']} completed: {data['successful_count']} files packaged.")
print(f"ZIP Download URL: {data['zip_download_url']}")`,

      javascript: `import axios from 'axios';
import FormData from 'form-data';
import fs from 'fs';

// 📦 Bulk Batch Conversion via Node.js
const form = new FormData();
form.append('files', fs.createReadStream('doc1.pdf'));
form.append('files', fs.createReadStream('doc2.pdf'));
form.append('operation', 'pdf_to_docx');

const res = await axios.post('http://localhost:8000/api/batch/convert', form, {
  headers: {
    ...form.getHeaders(),
    Authorization: 'Bearer YOUR_AUTH_TOKEN'
  }
});
console.log('ZIP URL:', res.data.zip_download_url);`,

      webhooks: `# Webhook payload sent on batch completion:
{
  "event": "batch.completed",
  "batch_id": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
  "successful_count": 15,
  "failed_count": 0,
  "zip_download_url": "/api/files/download/9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
  "timestamp": "2026-09-11T14:30:00Z"
}`
    },

    signature: {
      curl: `# ✍️ Stamp Cryptographic Signature into PDF
curl -X POST "http://localhost:8000/api/pdf/sign-and-fill" \\
  -F "file=@agreement.pdf" \\
  -F 'elements_json=[{"type":"signature","page":1,"x":100,"y":700,"width":150,"height":50,"data":"data:image/png;base64,..."}]' \\
  -F "signer_name=Jane Doe" \\
  -o "signed_agreement.pdf"`,

      python: `import requests
import json

# ✍️ Sign & Fill Document Programmatically
url = "http://localhost:8000/api/pdf/sign-and-fill"
elements = [
    {
        "type": "signature",
        "page": 1,
        "x": 120,
        "y": 680,
        "width": 140,
        "height": 45,
        "data": "data:image/png;base64,iVBORw0KGgo..."
    },
    {
        "type": "date",
        "page": 1,
        "x": 350,
        "y": 695,
        "text": "2026-09-11",
        "font_size": 12
    }
]

files = {"file": open("nda_template.pdf", "rb")}
data = {"elements_json": json.dumps(elements), "signer_name": "Dr. Aris Thorne"}

res = requests.post(url, files=files, data=data)
with open("nda_certified_signed.pdf", "wb") as f:
    f.write(res.content)
print("Signed PDF written with cryptographic audit trail!")`,

      javascript: `// ✍️ Flatten Tamper-Evident Signatures in Browser or Node
const formData = new FormData();
formData.append('file', pdfBlob);
formData.append('elements_json', JSON.stringify([
  { type: 'signature', page: 1, x: 100, y: 700, width: 150, height: 50, data: sigBase64 }
]));
formData.append('signer_name', 'Alex Mercer');

const response = await fetch('/api/pdf/sign-and-fill', {
  method: 'POST',
  body: formData
});
const signedPdfBlob = await response.blob();`,

      webhooks: `# Audit trail embedded in PDF Producer metadata:
{
  "certified_by": "DocuFlow AI Cryptographic Signer",
  "document_sha256": "4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb08b5531fcacdabf8a",
  "signer": "Alex Mercer",
  "timestamp": "2026-09-11T14:35:00Z"
}`
    },

    redact: {
      curl: `# 🛡️ 1. Scan PDF for PII Entities (Email, SSN, Credit Cards, Aadhaar)
curl -X POST "http://localhost:8000/api/pdf/scan-pii" \\
  -F "file=@confidential_statement.pdf"

# 🛡️ 2. Apply Permanent Pixel & Vector Redactions
curl -X POST "http://localhost:8000/api/pdf/apply-redactions" \\
  -F "file=@confidential_statement.pdf" \\
  -F 'redactions_json=[{"page":1,"bbox":[120,340,300,360],"category":"credit_card"}]' \\
  -o "sanitized_statement.pdf"`,

      python: `import requests
import json

# 🛡️ Automated PII Discovery & Deep Sanitization
scan_url = "http://localhost:8000/api/pdf/scan-pii"
files = {"file": open("customer_records.pdf", "rb")}
scan_res = requests.post(scan_url, files=files).json()

print(f"Found {scan_res['total_found']} sensitive PII instances:")
for pii in scan_res["redactions"]:
    print(f" - [{pii['category']}] {pii['text_preview']} on page {pii['page']}")

# Apply burn-in
apply_url = "http://localhost:8000/api/pdf/apply-redactions"
files = {"file": open("customer_records.pdf", "rb")}
data = {"redactions_json": json.dumps(scan_res["redactions"])}

clean_pdf = requests.post(apply_url, files=files, data=data).content
with open("customer_records_redacted.pdf", "wb") as f:
    f.write(clean_pdf)
print("Sanitized document saved. Glyph streams and pixels purged.")`,

      javascript: `// 🛡️ Client-side trigger for PII Redaction
const scanRes = await fetch('/api/pdf/scan-pii', { method: 'POST', body: formData });
const { redactions } = await scanRes.json();

// Confirm and burn out
const applyForm = new FormData();
applyForm.append('file', file);
applyForm.append('redactions_json', JSON.stringify(redactions));

const res = await fetch('/api/pdf/apply-redactions', { method: 'POST', body: applyForm });
const sanitizedBlob = await res.blob();`,

      webhooks: `# PII Scanner supports categories:
- email (RFC 5322 regex)
- phone (International & E.164)
- credit_card (Visa, MC, Amex, Discover with Luhn Check)
- ssn (US Social Security Numbers)
- aadhaar (Indian 12-digit UIDAI format)
- pan (Indian Income Tax Permanent Account Number)
- ip_address (IPv4 / IPv6 addresses)`
    }
  };

  const currentSnippet = codeSnippets[activeSnippetCategory]?.[activeTab] || '';

  const copyCode = () => {
    navigator.clipboard.writeText(currentSnippet);
    toast.success('Code snippet copied to clipboard!');
  };

  const copyApiKey = (keyText: string) => {
    navigator.clipboard.writeText(keyText);
    toast.success('API Key copied to clipboard!');
  };

  return (
    <div className="min-h-screen pt-28 pb-20 px-4 sm:px-6 relative z-10">
      <div className="max-w-5xl mx-auto space-y-12">
        {/* Hero */}
        <div className="text-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold text-cyan-800 bg-cyan-50 border border-cyan-200 mb-4 shadow-xs">
            <Terminal className="w-3.5 h-3.5 text-cyan-600" />
            <span>Developer REST API & Webhooks</span>
          </div>
          <h1 className="text-4xl sm:text-6xl font-black text-slate-900 tracking-tight mb-4">
            DocuFlow AI <span className="gradient-text">Developer Platform</span>
          </h1>
          <p className="text-slate-600 text-base sm:text-lg max-w-2xl mx-auto leading-relaxed font-medium">
            Integrate enterprise-grade document conversion, digital signatures, AI extraction, and PII redaction directly into your applications with unified REST endpoints and webhooks.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-4">
            <a
              href="http://localhost:8000/docs"
              target="_blank"
              rel="noreferrer"
              className="btn-primary inline-flex items-center gap-2 text-sm py-2.5 px-5 shadow-sm"
            >
              <span>Interactive Swagger UI</span>
              <ExternalLink className="w-4 h-4" />
            </a>
            <a
              href="http://localhost:8000/redoc"
              target="_blank"
              rel="noreferrer"
              className="btn-secondary inline-flex items-center gap-2 text-sm py-2.5 px-5 shadow-xs"
            >
              <span>ReDoc Specification</span>
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        </div>

        {/* API Key Management Portal */}
        <div className="glass-card rounded-2xl p-6 sm:p-8 border border-slate-200/80 shadow-xl bg-white/95 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
            <div>
              <div className="flex items-center space-x-2">
                <Key className="w-5 h-5 text-brand-600" />
                <h2 className="text-xl font-bold text-slate-900">Live API Keys</h2>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                Pass your API key in the <code className="text-brand-600 font-mono font-bold bg-brand-50 px-1 py-0.5 rounded border border-brand-200">X-API-Key</code> request header or as a Bearer token.
              </p>
            </div>

            {isAuthenticated && (
              <form onSubmit={handleCreateKey} className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="Key label (e.g. Production Web)"
                  value={newKeyName}
                  onChange={(e) => setNewKeyName(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-brand-500 w-48 sm:w-56 shadow-xs"
                />
                <button
                  type="submit"
                  disabled={isCreatingKey}
                  className="btn-primary text-xs py-2 px-3 flex items-center gap-1.5 whitespace-nowrap shadow-xs"
                >
                  {isCreatingKey ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  <span>Generate Key</span>
                </button>
              </form>
            )}
          </div>

          {/* Newly Created Key Banner (Shown Only Once) */}
          <AnimatePresence>
            {newlyCreatedKey && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="bg-emerald-50 border border-emerald-300 rounded-xl p-4 text-emerald-900 space-y-2 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 text-emerald-800">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    New API Key Generated: {newlyCreatedKey.name}
                  </span>
                  <button
                    onClick={() => setNewlyCreatedKey(null)}
                    className="text-xs text-slate-500 hover:text-slate-800"
                  >
                    Dismiss
                  </button>
                </div>
                <p className="text-xs text-emerald-800 font-medium">
                  ⚠️ Make sure to copy this key now. For security purposes, it will never be displayed again.
                </p>
                <div className="flex items-center gap-2 bg-white p-2 rounded-lg border border-emerald-200 shadow-xs">
                  <code className="font-mono text-xs text-emerald-700 font-bold flex-1 select-all break-all">
                    {newlyCreatedKey.full_key}
                  </code>
                  <button
                    onClick={() => copyApiKey(newlyCreatedKey.full_key)}
                    className="p-1.5 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-700 transition"
                    title="Copy Key"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Keys List */}
          {!isAuthenticated ? (
            <div className="text-center py-8 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
              <Lock className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-700">Sign in to manage your developer credentials</p>
              <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1 mb-4">
                Generate production API keys with up to 1,000 requests/minute and configure HMAC webhooks.
              </p>
              <Link to="/login" className="btn-primary text-xs py-2 px-4 inline-flex items-center gap-1.5 shadow-xs">
                <span>Sign In to DocuFlow</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          ) : isLoadingKeys ? (
            <div className="py-6 flex justify-center text-slate-400">
              <RefreshCw className="w-5 h-5 animate-spin" />
            </div>
          ) : apiKeys.length === 0 ? (
            <div className="text-center py-6 text-slate-500 text-xs">
              No API keys created yet. Enter a label above and click "Generate Key" to get your first secret key.
            </div>
          ) : (
            <div className="space-y-2.5">
              {apiKeys.map((k) => (
                <div
                  key={k.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between p-3.5 rounded-xl bg-slate-50 border border-slate-200 gap-3 shadow-2xs"
                >
                  <div className="flex items-center space-x-3">
                    <div className="p-2 rounded-lg bg-brand-50 text-brand-600 border border-brand-200">
                      <Key className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="text-sm font-bold text-slate-900">{k.name}</span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-200 text-slate-700 font-semibold">
                          {k.rate_limit_per_min} req/min
                        </span>
                      </div>
                      <div className="flex items-center space-x-3 text-xs text-slate-500 mt-0.5 font-mono">
                        <span>Prefix: {k.key_prefix}</span>
                        {k.last_used_at && (
                          <span>• Last used: {new Date(k.last_used_at).toLocaleDateString()}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => handleRevokeKey(k.id)}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 flex items-center space-x-1.5 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Revoke</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Interactive Code Snippets */}
        <div className="glass-card rounded-2xl p-6 border border-slate-200/80 shadow-xl bg-white/95 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
            {/* Category Selector */}
            <div className="flex flex-wrap items-center gap-2">
              {[
                { id: 'v1_convert', label: 'Universal /api/v1/convert' },
                { id: 'batch', label: 'Batch Converter' },
                { id: 'signature', label: 'Digital Signatures' },
                { id: 'redact', label: 'PII Redaction' },
              ].map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setActiveSnippetCategory(cat.id as any)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                    activeSnippetCategory === cat.id
                      ? 'bg-slate-900 text-white font-semibold shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 bg-slate-100'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Language Selector */}
            <div className="flex items-center gap-1.5">
              {(['curl', 'python', 'javascript', 'webhooks'] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`px-2.5 py-1 rounded-md text-xs font-mono uppercase font-semibold transition-all ${
                    activeTab === tab
                      ? 'bg-brand-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab === 'javascript' ? 'Node.js' : tab}
                </button>
              ))}
              <button
                onClick={copyCode}
                className="btn-secondary text-xs py-1 px-2.5 ml-2 flex items-center gap-1 shadow-2xs"
                title="Copy Snippet"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy</span>
              </button>
            </div>
          </div>

          <pre className="p-4 rounded-xl bg-slate-950 font-mono text-xs sm:text-sm text-slate-200 overflow-x-auto leading-relaxed border border-slate-800 shadow-md">
            {currentSnippet}
          </pre>
        </div>

        {/* Flagship REST Endpoints List */}
        <div>
          <h2 className="text-2xl font-black text-slate-900 mb-6">Flagship Enterprise Endpoints</h2>
          <div className="space-y-3">
            {[
              { method: 'POST', path: '/api/v1/convert', desc: 'Universal public conversion endpoint authenticated via X-API-Key header' },
              { method: 'POST', path: '/api/batch/convert', desc: 'Convert up to 50 files in parallel and export as compressed .ZIP' },
              { method: 'POST', path: '/api/pdf/sign-and-fill', desc: 'Embed signatures, form fields, and cryptographic SHA-256 audit stamps' },
              { method: 'POST', path: '/api/pdf/scan-pii', desc: 'Detect credit cards, SSN, Aadhaar, PAN, emails, and phone numbers' },
              { method: 'POST', path: '/api/pdf/apply-redactions', desc: 'Burn out PII and physically purge glyph vectors & raster pixels' },
              { method: 'POST', path: '/api/ocr/extract', desc: 'High-accuracy OCR for scanned documents, images, and invoices' },
              { method: 'POST', path: '/api/ai/extract-invoice', desc: 'Extract structured vendor, line items, and financial metrics' },
              { method: 'POST', path: '/api/developer/webhooks', desc: 'Register HMAC-SHA256 signed webhooks for async completion events' },
            ].map((ep) => (
              <div
                key={ep.path}
                className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="flex items-center gap-3">
                  <span className="px-2.5 py-1 rounded-md text-[11px] font-mono font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    {ep.method}
                  </span>
                  <code className="text-sm text-slate-900 font-mono font-semibold">{ep.path}</code>
                </div>
                <p className="text-xs text-slate-500 font-medium">{ep.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};



// ─── LEGAL PAGE SHELL ─────────────────────────────────────────────────────────

const LEGAL_LINKS = [
  { label: 'Privacy Policy', to: '/privacy' },
  { label: 'Terms of Service', to: '/terms' },
  { label: 'Refund Policy', to: '/refund' },
  { label: 'Cookie Policy', to: '/cookies' },
  { label: 'Accessibility', to: '/accessibility' },
];

const LegalShell: React.FC<{ title: string; lastUpdated: string; badge?: string; children: React.ReactNode }> = ({
  title, lastUpdated, badge, children,
}) => {
  return (
  <div className="min-h-screen relative z-10" style={{ background: 'linear-gradient(160deg, #f0f4ff 0%, #faf9ff 40%, #f8fafc 100%)' }}>
    {/* Decorative gradient blob */}
    <div className="absolute top-0 right-0 w-[600px] h-[400px] pointer-events-none" style={{ background: 'radial-gradient(ellipse at top right, rgba(59,91,252,0.08) 0%, transparent 70%)' }} />
    <div className="absolute top-0 left-0 w-[400px] h-[300px] pointer-events-none" style={{ background: 'radial-gradient(ellipse at top left, rgba(217,70,239,0.05) 0%, transparent 70%)' }} />

    {/* Hero Header */}
    <div className="pt-28 pb-10 px-4 sm:px-6 border-b border-slate-200/70">
      <div className="max-w-3xl mx-auto">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs text-slate-400 mb-5">
          <Link to="/" className="hover:text-brand-600 transition-colors font-medium">Home</Link>
          <span className="text-slate-300">/</span>
          <span className="text-slate-600 font-semibold">{title}</span>
        </div>

        {/* Badge + Title */}
        <div className="flex items-center gap-3 mb-3">
          {badge && (
            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold text-brand-700 bg-brand-50 border border-brand-200">
              {badge}
            </span>
          )}
        </div>
        <h1 className="text-4xl sm:text-5xl font-black text-slate-900 mb-2 tracking-tight">
          {title}
        </h1>
        <p className="text-sm text-slate-400 font-medium">
          Last updated: <span className="text-slate-600">{lastUpdated}</span>
        </p>
      </div>
    </div>

    {/* Legal Nav Pills */}
    <div className="border-b border-slate-200/70 bg-white/60 backdrop-blur-sm sticky top-0 z-20">
      <div className="max-w-3xl mx-auto px-4 sm:px-6">
        <div className="flex gap-1 overflow-x-auto scrollbar-none py-3">
          {LEGAL_LINKS.map(l => {
            const isActive = typeof window !== 'undefined' && window.location.pathname === l.to;
            return (
              <Link
                key={l.to}
                to={l.to}
                className={`shrink-0 text-xs font-semibold px-3.5 py-1.5 rounded-full transition-all whitespace-nowrap ${
                  isActive
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'text-slate-500 hover:text-brand-700 hover:bg-brand-50 border border-slate-200 bg-white'
                }`}
              >
                {l.label}
              </Link>
            );
          })}
        </div>
      </div>
    </div>

    {/* Content */}
    <div className="px-4 sm:px-6 py-10">
      <div className="max-w-3xl mx-auto">
        <div className="bg-white border border-slate-200/80 rounded-2xl shadow-sm divide-y divide-slate-100">
          {children}
        </div>

        {/* Footer contact strip */}
        <div className="mt-8 rounded-2xl bg-gradient-to-r from-brand-50 to-purple-50 border border-brand-100 p-5 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-slate-800 mb-0.5">Have a question about this policy?</p>
            <p className="text-xs text-slate-500">Our team will respond within 2 business days.</p>
          </div>
          <a
            href="mailto:support@docuflowai.com"
            className="shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shadow-sm transition-colors"
          >
            Contact Support
          </a>
        </div>
      </div>
    </div>
  </div>
  );
};

const LegalSection: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="px-8 sm:px-10 py-7 first:pt-8 last:pb-8">
    <h2 className="text-base font-bold text-slate-900 mb-4 flex items-center gap-2.5">
      <span className="inline-block w-1 h-5 rounded-full bg-gradient-to-b from-brand-500 to-purple-500 shrink-0" />
      {title}
    </h2>
    <div className="text-slate-600 text-sm leading-relaxed space-y-3">{children}</div>
  </section>
);

// ─── PRIVACY POLICY ───────────────────────────────────────────────────────────

export const PrivacyPage: React.FC = () => (
  <LegalShell title="Privacy Policy" lastUpdated="September 2026">
    <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-4 mb-8 text-sm text-indigo-800">
      <strong>Summary:</strong> We collect only what is necessary. Your uploaded files are processed and auto-deleted. We do not sell your data.
    </div>
    <LegalSection title="1. Who We Are">
      <p>DocuFlow AI is operated by <strong>DocuFlow AI</strong>, based in India. We provide AI-powered document processing at <strong>docuflowai.com</strong>. Contact: <a href="mailto:support@docuflowai.com" className="text-indigo-600 hover:underline">support@docuflowai.com</a></p>
    </LegalSection>
    <LegalSection title="2. What We Collect">
      <ul className="list-disc pl-5 space-y-1.5">
        <li><strong>Account info:</strong> Name, email, password (hashed — we never store plain-text passwords).</li>
        <li><strong>Uploaded files:</strong> Temporarily stored for processing; auto-deleted within 2 hours for anonymous users.</li>
        <li><strong>Usage data:</strong> Tool usage, page visits, error events — used to improve the service.</li>
        <li><strong>Payment info:</strong> Transaction references only. Card numbers are handled by Razorpay.</li>
        <li><strong>Device info:</strong> Browser type, OS, IP address — used for security and rate limiting.</li>
      </ul>
      <p>We do <strong>not</strong> collect precise location, biometric data, or other sensitive personal information.</p>
    </LegalSection>
    <LegalSection title="3. How We Use Your Data">
      <ul className="list-disc pl-5 space-y-1.5">
        <li>To provide and operate the DocuFlow AI platform.</li>
        <li>To process your files and deliver results.</li>
        <li>To send transactional emails (verification, password reset).</li>
        <li>To improve and debug the platform.</li>
        <li>To prevent abuse, fraud, and security threats.</li>
        <li>To comply with legal obligations.</li>
      </ul>
      <p>We do <strong>not</strong> use your files to train AI models. We do <strong>not</strong> sell your data.</p>
    </LegalSection>
    <LegalSection title="4. File Retention">
      <p>Uploaded files are auto-deleted after processing (default: 2 hours for temporary files). You can delete files at any time from Dashboard → My Files. Account data is retained while your account is active.</p>
    </LegalSection>
    <LegalSection title="5. Third Parties We Use">
      <ul className="list-disc pl-5 space-y-1.5">
        <li><strong>Cloud hosting:</strong> Server and file storage infrastructure.</li>
        <li><strong>AI providers (Groq, Google, OpenAI):</strong> File content may be sent to generate AI results.</li>
        <li><strong>Razorpay:</strong> Payment processing. Their privacy policy applies to payment data.</li>
        <li><strong>Sentry:</strong> Error and crash reporting.</li>
      </ul>
      <p>We do not share data with advertisers or data brokers.</p>
    </LegalSection>
    <LegalSection title="6. Cookies">
      <p>Essential cookies keep you logged in. Analytics cookies are only set with your consent. See our <Link to="/cookies" className="text-indigo-600 hover:underline">Cookie Policy</Link>.</p>
    </LegalSection>
    <LegalSection title="7. Your Rights">
      <ul className="list-disc pl-5 space-y-1.5">
        <li><strong>Access:</strong> Request a copy of your data.</li>
        <li><strong>Correct:</strong> Update inaccurate data via Dashboard → Settings.</li>
        <li><strong>Delete:</strong> Delete your account and all data via Dashboard → Settings → Delete Account.</li>
        <li><strong>Export:</strong> Download your data via Dashboard → Settings → Export My Data.</li>
        <li><strong>Withdraw cookie consent:</strong> Manage preferences at any time.</li>
      </ul>
    </LegalSection>
    <LegalSection title="8. Security">
      <p>We use HTTPS encryption, hashed passwords, rate limiting, input validation, file type validation, and path traversal protection. No system is 100% secure.</p>
    </LegalSection>
    <LegalSection title="9. Children">
      <p>DocuFlow AI is not directed at children under 13. We do not knowingly collect data from children.</p>
    </LegalSection>
    <LegalSection title="10. Changes">
      <p>We may update this policy from time to time. The "Last Updated" date will reflect changes. Continued use means acceptance of the updated policy.</p>
    </LegalSection>
  </LegalShell>
);

// ─── TERMS OF SERVICE ─────────────────────────────────────────────────────────

export const TermsPage: React.FC = () => (
  <LegalShell title="Terms of Service" lastUpdated="September 2026">
    <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-8 text-sm text-amber-800">
      <strong>Summary:</strong> Use DocuFlow AI lawfully. You own your files. The service is provided "as is". We may suspend accounts that violate these terms.
    </div>
    <LegalSection title="1. Acceptance">
      <p>By using DocuFlow AI ("the Service"), you agree to these Terms. If you do not agree, please do not use the Service. The Service is operated by <strong>DocuFlow AI</strong>, India.</p>
    </LegalSection>
    <LegalSection title="2. What We Provide">
      <p>AI-powered document tools: PDF conversion, editing, compression, OCR, image/audio/video processing, and AI-based document analysis. Some features require a paid account.</p>
    </LegalSection>
    <LegalSection title="3. Your Account">
      <ul className="list-disc pl-5 space-y-1.5">
        <li>Provide accurate information when registering.</li>
        <li>Keep your password secure — you are responsible for all activity under your account.</li>
        <li>Notify us immediately at <a href="mailto:support@docuflowai.com" className="text-indigo-600 hover:underline">support@docuflowai.com</a> if you suspect unauthorized access.</li>
        <li>One account per person.</li>
      </ul>
    </LegalSection>
    <LegalSection title="4. Acceptable Use">
      <p>You must not:</p>
      <ul className="list-disc pl-5 space-y-1.5">
        <li>Upload files containing illegal content, malware, or copyright-infringing material.</li>
        <li>Process documents you do not have permission to process.</li>
        <li>Reverse-engineer, scrape, or abuse the Service.</li>
        <li>Use automated scripts beyond your plan limits.</li>
        <li>Impersonate any person or entity.</li>
        <li>Use the Service for any unlawful purpose under Indian or applicable international law.</li>
      </ul>
    </LegalSection>
    <LegalSection title="5. Your Files">
      <p>You own your files. By uploading, you grant us a limited, temporary license to process them to deliver the requested service. We do not use your files to train AI models. Files are deleted automatically after processing.</p>
    </LegalSection>
    <LegalSection title="6. Intellectual Property">
      <p>The DocuFlow AI platform, brand, and software are our property. You may not copy, modify, or distribute them without written permission.</p>
    </LegalSection>
    <LegalSection title="7. Payments">
      <p>Paid plans are billed recurring via Razorpay. See our <Link to="/refund" className="text-indigo-600 hover:underline">Refund Policy</Link>.</p>
    </LegalSection>
    <LegalSection title="8. Disclaimer">
      <p>The Service is provided <strong>"as is"</strong> without warranty of any kind. We do not guarantee uninterrupted service or accuracy of AI-generated results. You use the Service at your own risk.</p>
    </LegalSection>
    <LegalSection title="9. Limitation of Liability">
      <p>To the fullest extent permitted by law, DocuFlow AI shall not be liable for indirect or consequential damages. Our total liability shall not exceed the amount you paid us in the preceding 30 days.</p>
    </LegalSection>
    <LegalSection title="10. Governing Law">
      <p>These Terms are governed by the laws of India. Disputes shall be resolved in the courts of <strong>Hyderabad, Telangana</strong>, India.</p>
    </LegalSection>
    <LegalSection title="11. Changes">
      <p>We may update these Terms. Registered users will be notified of significant changes by email. Continued use constitutes acceptance.</p>
    </LegalSection>
  </LegalShell>
);

// ─── REFUND POLICY ────────────────────────────────────────────────────────────

export const RefundPage: React.FC = () => (
  <LegalShell title="Refund Policy" lastUpdated="September 2026">
    <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 mb-8 text-sm text-emerald-800">
      <strong>Summary:</strong> 7-day money-back guarantee on new paid subscriptions. No refunds after 7 days or on renewals.
    </div>
    <LegalSection title="1. Free Plan">
      <p>DocuFlow AI offers a free plan with no credit card required. There is nothing to refund for free plan usage.</p>
    </LegalSection>
    <LegalSection title="2. 7-Day Money-Back Guarantee">
      <p>If you subscribe to a paid plan and are not satisfied, you may request a full refund within <strong>7 days</strong> of your initial subscription. Email <a href="mailto:support@docuflowai.com" className="text-indigo-600 hover:underline">support@docuflowai.com</a> with your registered email and transaction details. Refunds are processed within 5–10 business days via Razorpay.</p>
    </LegalSection>
    <LegalSection title="3. When Refunds Are Not Available">
      <ul className="list-disc pl-5 space-y-1.5">
        <li>Requests made after 7 days of the initial subscription date.</li>
        <li>Renewal billing cycles — cancel before renewal to avoid future charges.</li>
        <li>Accounts suspended for Terms of Service violations.</li>
        <li>Repeated subscription-and-refund abuse.</li>
        <li>One-time credits that have already been used.</li>
      </ul>
    </LegalSection>
    <LegalSection title="4. Cancellation">
      <p>Cancel anytime from Dashboard → Subscription. You retain access until the end of your billing period. Cancellation alone does not trigger a refund unless within the 7-day window.</p>
    </LegalSection>
    <LegalSection title="5. Billing Disputes">
      <p>Contact us within 30 days of an incorrect charge at <a href="mailto:support@docuflowai.com" className="text-indigo-600 hover:underline">support@docuflowai.com</a>.</p>
    </LegalSection>
  </LegalShell>
);

// ─── COOKIE POLICY ────────────────────────────────────────────────────────────

export const CookiePage: React.FC = () => (
  <LegalShell title="Cookie Policy" lastUpdated="September 2026">
    <div className="bg-purple-50 border border-purple-200 rounded-xl p-4 mb-8 text-sm text-purple-800">
      <strong>Summary:</strong> Essential cookies keep the site working. Optional analytics cookies are only set with your consent.
    </div>
    <LegalSection title="1. What Are Cookies?">
      <p>Cookies are small text files stored on your device by your browser. They help websites remember your session and preferences.</p>
    </LegalSection>
    <LegalSection title="2. Cookies We Use">
      <div className="space-y-4">
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
          <p className="font-bold text-slate-900 mb-2">🔒 Essential Cookies — Always Active</p>
          <p className="text-xs text-slate-500 mb-3">Required for the site to function. Cannot be disabled.</p>
          <table className="w-full text-xs border-collapse">
            <thead><tr className="text-left text-slate-500 border-b border-slate-200"><th className="pb-2 pr-4">Cookie</th><th className="pb-2 pr-4">Purpose</th><th className="pb-2">Duration</th></tr></thead>
            <tbody>
              <tr className="border-b border-slate-100"><td className="py-1.5 pr-4 font-mono">auth_token</td><td className="py-1.5 pr-4">Keeps you logged in</td><td className="py-1.5">30 days</td></tr>
              <tr className="border-b border-slate-100"><td className="py-1.5 pr-4 font-mono">session</td><td className="py-1.5 pr-4">Session security</td><td className="py-1.5">Session</td></tr>
              <tr><td className="py-1.5 pr-4 font-mono">cookie_consent</td><td className="py-1.5 pr-4">Stores your cookie choice</td><td className="py-1.5">1 year</td></tr>
            </tbody>
          </table>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
          <p className="font-bold text-slate-900 mb-2">📊 Analytics Cookies — Optional (requires consent)</p>
          <table className="w-full text-xs border-collapse">
            <thead><tr className="text-left text-slate-500 border-b border-slate-200"><th className="pb-2 pr-4">Cookie</th><th className="pb-2 pr-4">Purpose</th><th className="pb-2">Duration</th></tr></thead>
            <tbody>
              <tr className="border-b border-slate-100"><td className="py-1.5 pr-4 font-mono">_analytics</td><td className="py-1.5 pr-4">Page views and usage analytics</td><td className="py-1.5">1 year</td></tr>
              <tr><td className="py-1.5 pr-4 font-mono">_sentry</td><td className="py-1.5 pr-4">Error tracking</td><td className="py-1.5">Session</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </LegalSection>
    <LegalSection title="3. Managing Preferences">
      <ul className="list-disc pl-5 space-y-1.5">
        <li>Click <strong>"Cookie Settings"</strong> in the site footer at any time.</li>
        <li>Clear cookies via your browser settings (you will be logged out).</li>
        <li>Use your browser's built-in privacy controls.</li>
      </ul>
    </LegalSection>
    <LegalSection title="4. Third-Party Cookies">
      <p>Razorpay may set cookies on their checkout pages, governed by Razorpay's own cookie policy.</p>
    </LegalSection>
    <LegalSection title="5. Updates">
      <p>We may update this policy when we add or change cookies. The "Last Updated" date will reflect any changes.</p>
    </LegalSection>
  </LegalShell>
);

// ─── ACCESSIBILITY STATEMENT ──────────────────────────────────────────────────

export const AccessibilityPage: React.FC = () => (
  <LegalShell title="Accessibility Statement" lastUpdated="September 2026">
    <div className="bg-teal-50 border border-teal-200 rounded-xl p-4 mb-8 text-sm text-teal-800">
      <strong>Our commitment:</strong> We are working to make DocuFlow AI accessible to everyone, including people with disabilities. This is an ongoing effort.
    </div>
    <LegalSection title="1. Our Commitment">
      <p>DocuFlow AI is committed to making our platform accessible and usable by as many people as possible. We aim to meet <strong>WCAG 2.1 Level AA</strong> guidelines to the best of our ability.</p>
    </LegalSection>
    <LegalSection title="2. What We Have Done">
      <ul className="list-disc pl-5 space-y-1.5">
        <li>Keyboard navigation across all major interactive elements.</li>
        <li>Visible focus states on buttons, links, and form fields.</li>
        <li>Semantic HTML with a single H1 per page and proper heading hierarchy.</li>
        <li>Alternative text on images and icon-only buttons.</li>
        <li>Sufficient color contrast on primary UI elements.</li>
        <li>ARIA labels on interactive components.</li>
        <li>Responsive design that works at all screen sizes and zoom levels up to 200%.</li>
        <li>Clear error messages that describe what went wrong and how to fix it.</li>
        <li>Touch-friendly controls with adequate tap target sizes on mobile.</li>
      </ul>
    </LegalSection>
    <LegalSection title="3. Known Limitations">
      <ul className="list-disc pl-5 space-y-1.5">
        <li>Some advanced PDF editing tools use canvas interfaces that may not be fully screen-reader compatible.</li>
        <li>Drag-and-drop uploaders — click-to-browse keyboard alternatives are always available.</li>
        <li>Some third-party components may not yet be fully accessible — we are working to improve these.</li>
      </ul>
    </LegalSection>
    <LegalSection title="4. Getting Help">
      <p>If you encounter accessibility barriers, contact us:</p>
      <ul className="list-disc pl-5 space-y-1.5">
        <li>Email: <a href="mailto:support@docuflowai.com" className="text-indigo-600 hover:underline">support@docuflowai.com</a></li>
        <li>Subject line: <strong>Accessibility Support</strong></li>
      </ul>
      <p>We will respond within 2 business days.</p>
    </LegalSection>
    <LegalSection title="5. Ongoing Improvement">
      <p>We regularly test with keyboard-only navigation and screen readers. We welcome feedback. This statement was last reviewed in September 2026.</p>
    </LegalSection>
  </LegalShell>
);
