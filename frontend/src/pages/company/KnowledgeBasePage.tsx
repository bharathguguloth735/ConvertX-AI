import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  HelpCircle,
  ArrowRight,
  ExternalLink,
  ChevronRight,
  CheckCircle2,
  ThumbsUp,
  ThumbsDown,
  X,
  BookOpen,
} from 'lucide-react';
import { SeoHead } from '@/components/SeoHead';
import { AICreditTrackerBanner } from '@/components/ai/AICreditTracker';
import { useAICredits } from '@/hooks/useAICredits';
import { DEFAULT_AI_PROCESS_COSTS, useAICreditStore } from '@/store/aiCreditStore';
import { SUBSCRIPTION_PLANS } from '@/utils/tools';

interface Article {
  id: string;
  category: 'getting-started' | 'pdf' | 'ai' | 'security' | 'billing';
  title: string;
  summary: string;
  readTime: string;
  tags: string[];
  featured?: boolean;
  ctaLabel?: string;
  toolUrl?: string;
  toolLabel?: string;
  content: {
    overview: string;
    steps?: string[];
    tips?: string[];
    codeSnippet?: string;
  };
}

const KNOWLEDGE_ARTICLES: Article[] = [
  {
    id: 'how-to-merge-pdfs',
    category: 'pdf',
    title: 'How to Merge Multiple PDF Documents',
    summary:
      'Combine up to 20 PDF documents into a single organized file with instant drag-and-drop reordering and compression presets.',
    readTime: '2 min read',
    tags: ['PDF', 'Merge', 'Reorder', 'Productivity'],
    toolUrl: '/tools/pdf/merge',
    toolLabel: 'Open PDF Merger',
    content: {
      overview:
        'ConvertXAI provides a lossless, dual-engine PDF merger. You can assemble multiple documents, reorder their sequence visually, and choose from lossless or size-optimized compression presets before generating your merged PDF.',
      steps: [
        'Navigate to the PDF Merger tool from the header or tools catalog.',
        'Drag and drop your PDF files into the upload zone (or click "Browse Files").',
        'Use the visual cards to drag and rearrange documents in your desired sequence.',
        'Choose a compression profile: Lossless Quality, Balanced (50%), or Ultra-Compressed (25%).',
        'Click "Merge PDFs" to generate and download your combined document instantly.',
      ],
      tips: [
        'In-browser local processing is available for complete offline privacy.',
        'Encrypted PDFs can be merged after providing their unlock password in the inspector.',
      ],
    },
  },
  {
    id: 'optical-character-recognition',
    category: 'pdf',
    title: 'Extracting Text from Scanned PDFs & Photos with OCR',
    summary:
      'Turn paper scans, receipts, invoices, and photos into searchable PDFs, formatted Markdown, or editable Word documents.',
    readTime: '3 min read',
    tags: ['OCR', 'Scans', 'Searchable PDF', 'Text Extraction'],
    toolUrl: '/tools/ocr',
    toolLabel: 'Launch OCR Studio',
    content: {
      overview:
        'Our Optical Character Recognition (OCR) engine analyzes scanned documents and photos using dual Tesseract v5 and deep neural models, accurately extracting text across 10+ languages including Latin, Devanagari (Hindi), Arabic, and CJK scripts.',
      steps: [
        'Open the Standalone OCR Tool at /tools/ocr.',
        'Upload your scanned PDF, PNG, JPG, or TIFF document.',
        'Select the document language script (e.g., Auto-Detect, English, Hindi, Spanish).',
        'Select your export target: Plain Text (.txt), Markdown (.md), Editable Word (.docx), or Searchable PDF (.pdf).',
        'Inspect the extracted text in the live editor, copy to clipboard, or download your file.',
      ],
      tips: [
        'Ensure scanned images have a resolution of at least 200 DPI for maximum character recognition accuracy.',
        'Searchable PDF export preserves the visual layout while overlaying an invisible selectable text layer.',
      ],
    },
  },
  {
    id: 'document-chat-rag',
    category: 'ai',
    title: 'Ask Document: Chatting with Complex PDFs using AI',
    summary:
      'Upload contracts, financial reports, or research papers and query them with semantic retrieval-augmented generation (RAG).',
    readTime: '4 min read',
    tags: ['AI', 'RAG', 'Ask Document', 'Research'],
    toolUrl: '/tools/ai/ask',
    toolLabel: 'Open Ask Document',
    content: {
      overview:
        'Ask Document utilizes neural embeddings and multi-turn conversational AI to understand document context. Every answer includes pinpoint page citations and source snippets, eliminating hallucination and allowing verification.',
      steps: [
        'Select "Ask Document" under the AI Intelligence menu.',
        'Upload your source PDF, Word document, or text file.',
        'Wait 2-3 seconds for chunking, vector indexing, and embedding generation.',
        'Type natural language queries such as "Summarize section 3" or "What are the liability terms?".',
        'Inspect the generated answer alongside direct page reference citations.',
      ],
      tips: [
        'Pro plan users receive advanced reasoning models with 1M+ token context windows for book-length documents.',
        'Export full chat transcripts to Markdown or PDF at any time.',
      ],
    },
  },
  {
    id: 'zero-data-retention',
    category: 'security',
    title: 'ConvertXAI Security Architecture & Zero Data Retention',
    summary:
      'Learn how end-to-end TLS 1.3, AES-256 storage encryption, and automatic 24-hour purge policies safeguard your documents.',
    readTime: '3 min read',
    tags: ['Security', 'Privacy', 'Encryption', 'GDPR'],
    toolUrl: '/privacy',
    toolLabel: 'Read Privacy Policy',
    content: {
      overview:
        'ConvertXAI is engineered from the ground up on zero-knowledge and zero data retention principles. We treat user files as transient payloads, never as data assets.',
      steps: [
        'In-transit: All connections use TLS 1.3 with strict HTTPS redirection and HSTS enforcement.',
        'At-rest: Temporary processing buffers are encrypted using envelope AES-256 encryption.',
        'Lifecycle: Background Celery worker tasks execute automated retention scans every hour, permanently purging all uploaded and converted files after 24 hours.',
        'Client-side execution: Sensitive operations like PDF Merge, Split, and Page Rotation can execute entirely within your browser WebAssembly engine without leaving your device.',
      ],
      tips: [
        'You can manually trigger an immediate purge of any uploaded file from your User Dashboard at any time.',
        'ConvertXAI never uses user documents or customer data to train artificial intelligence models.',
      ],
    },
  },
  {
    id: 'batch-converter-guide',
    category: 'getting-started',
    title: 'Batch Processing: Converting up to 50 Files Simultaneously',
    summary:
      'Save hours by queuing multiple image, audio, video, or document conversions concurrently with a consolidated ZIP download.',
    readTime: '2 min read',
    tags: ['Batch', 'Zip', 'Productivity', 'Conversion'],
    toolUrl: '/tools/batch-converter',
    toolLabel: 'Open Batch Converter',
    content: {
      overview:
        'ConvertXAI Batch Converter allows you to drop mixed collections of files, assign individual or bulk target formats, and process them in parallel across our distributed asynchronous worker cluster.',
      steps: [
        'Navigate to /tools/batch-converter.',
        'Drop up to 50 files into the batch upload canvas.',
        'Choose a universal target format (e.g. Convert All to PDF) or customize output format per file.',
        'Click "Start Batch Conversion" to monitor live parallel progress bars.',
        'Download files individually or click "Download All as ZIP".',
      ],
      tips: [
        'Batch conversions run asynchronously; you can navigate away or close your browser and retrieve completed files from your Dashboard History.',
      ],
    },
  },
  {
    id: 'student-academic-discount',
    category: 'billing',
    title: 'Claiming the Student & Academic 70% Discount',
    summary:
      'Students and educators with active institutional credentials qualify for our Pro tier at only ₹99/month.',
    readTime: '2 min read',
    tags: ['Discount', 'Student', 'Academic', 'Pricing'],
    toolUrl: '/pricing',
    toolLabel: 'View Pricing & Student Tier',
    content: {
      overview:
        'We believe advanced document AI and productivity tools should be accessible to all learners. Our academic verification program unlocks full Pro features at a 70% permanent discount.',
      steps: [
        'Navigate to the Pricing page and click the "Student & Academic Verification" banner.',
        'Upload a photo or scan of your active student ID card or official university enrollment letter.',
        'Our automated OCR verification inspects expiration dates and institutional credentials within 30 seconds.',
        'Upon instant approval, your account is upgraded to the Student Pro rate (₹99/month).',
      ],
      tips: [
        'Verification is valid for 1 full academic year and can be easily renewed annually.',
        'Includes all Pro features: unlimited file sizes, priority Celery queues, and advanced AI models.',
      ],
    },
  },
  {
    id: 'offline-pwa-usage',
    category: 'getting-started',
    title: 'Using ConvertXAI Offline as a Native Desktop & Mobile App',
    summary:
      'Install ConvertXAI as a Progressive Web App (PWA) to run core PDF and image tools with zero internet connectivity.',
    readTime: '3 min read',
    tags: ['PWA', 'Offline', 'Desktop', 'Mobile'],
    toolUrl: '/tools',
    toolLabel: 'Browse In-Browser Tools',
    content: {
      overview:
        'ConvertXAI is a fully certified Progressive Web App with service worker caching and offline fallbacks. In-browser local tools continue functioning with complete privacy even when your connection drops.',
      steps: [
        'In Chrome, Edge, or Brave: Click the "Install" icon in your browser URL bar (or click "Install ConvertXAI" in our offline banner).',
        'On iOS / Safari: Tap the Share button and select "Add to Home Screen".',
        'Launch the standalone app from your desktop dock or home screen.',
        'Offline-ready tools (PDF Merge, Page Organizer, PDF Split) execute 100% locally with zero internet required.',
      ],
      tips: [
        'When offline, an indicator banner displays at the top of the app letting you know which tools operate locally.',
      ],
    },
  },
  {
    id: 'digital-signature-studio',
    category: 'pdf',
    title: 'Adding Legal eSignatures & Annotations to PDF Documents',
    summary:
      'Sign contracts, agreements, and NDAs digitally with cryptographically certified signatures, text callouts, and drawing tools.',
    readTime: '3 min read',
    tags: ['eSignature', 'PDF Edit', 'Digital Sign', 'Contracts'],
    toolUrl: '/tools/pdf/edit',
    toolLabel: 'Open Signature Studio',
    content: {
      overview:
        'ConvertXAI Signature Studio provides legally compliant eSignatures, customizable stamps, signature drawing pads, and full text editing without altering the underlying document geometry.',
      steps: [
        'Open the Signature Studio from /tools/pdf/edit or the PDF tools catalog.',
        'Upload your contract, NDA, agreement, or form.',
        'Select "Sign" and draw your signature on screen, type your name with custom cursive typography, or upload a photo of your signature.',
        'Position the signature stamp anywhere on the document canvas, resize as needed, and add timestamp or date annotations.',
        'Click "Export & Download" to generate a flattened, tamper-evident certified PDF.',
      ],
      tips: [
        'Flattening the signed document prevents unauthorized downstream modification of your signature stamp.',
        'All signing happens 100% locally in your browser memory for confidential contracts.',
      ],
    },
  },
];

const AI_CREDIT_GUIDE_ARTICLE: Article = {
  id: 'ai-credit-system',
  category: 'billing',
  title: 'Understanding the ConvertXAI AI Credit System & Plans',
  summary:
    'Learn how process-based AI credits work across Guest Trials, 20 Free Starter Credits, per-tool costs (1–3 credits), and monthly plan allowances.',
  readTime: '3 min read',
  tags: ['AI Credits', 'Quota', 'Billing', 'Plans'],
  toolUrl: '/pricing',
  toolLabel: 'View Plans & Credit Limits',
  content: {
    overview:
      'ConvertXAI uses a transparent, process-based AI credit system solely for AI Intelligence tools. Standard document conversions, PDF Merge/Split/Compress/eSign, OCR Studio, and Image/Audio/Video utilities consume 0 AI credits.',
    steps: [
      'Guest Trial (No Sign-In): Visitors receive 1 free AI trial run (or 1 document upload + 1 follow-up Q&A answer in Ask Document / AI Analyzer) before signing in.',
      'Free Starter Credits: Signing in or creating a free account immediately unlocks 20 Free AI Starter Credits per month.',
      'Lightweight AI (1 Credit): Quick Text Summary, Document Q&A Answer, Text & Subtitle Translation, Document Classification, and AI Assistant Chat.',
      'Document AI (2 Credits): File Summarization, Document RAG Indexing, File Translation, Invoice Structured Extraction, and Resume Neural Analysis.',
      'Heavy / Multi-Doc AI (3 Credits): Multi-Document Bundle Indexing and Whisper Audio Transcription.',
      'Track Live Usage: Monitor your Used and Remaining credits in the AI Credit Ticket inside every AI studio or under Dashboard → Usage & Quotas.',
    ],
    tips: [
      'Student accounts unlock 100 AI credits/month at ₹99/month, and Pro accounts include 500 AI credits/month.',
      'Business and Enterprise plans provide Unlimited AI credits with priority processing.',
    ],
  },
};

interface CreditCostTier {
  credits: number;
  tierLabel: string;
  badgeClass: string;
  items: string[];
}

function buildCreditCostTiers(processCosts?: Record<string, number>): CreditCostTier[] {
  const costOf = (key: string, fallback: number) =>
    processCosts?.[key] ?? DEFAULT_AI_PROCESS_COSTS[key] ?? fallback;
  return [
    {
      credits: costOf('summarize', 1),
      tierLabel: 'Lightweight AI',
      badgeClass:
        'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
      items: [
        'Quick Text Summary & Streaming Summary',
        'Document Q&A Follow-Up Answer',
        'Text & Subtitle Transcript Translation',
        'Document Classification & AI Assistant Chat',
      ],
    },
    {
      credits: costOf('index_document', 2),
      tierLabel: 'Document Processing AI',
      badgeClass:
        'bg-amber-50 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800',
      items: [
        'Document Analysis & File Summary',
        'Document RAG Indexing',
        'Full Document File Translation',
        'Invoice Structured Extraction & Resume AI',
      ],
    },
    {
      credits: costOf('transcribe', 3),
      tierLabel: 'Multi-Doc & Audio AI',
      badgeClass:
        'bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800',
      items: [
        'Multi-Document Bundle Indexing',
        'Whisper Audio-to-Text Transcription',
      ],
    },
  ];
}

export const KnowledgeBasePage: React.FC = () => {
  const [activeArticle, setActiveArticle] = useState<Article | null>(null);
  const [feedbackGiven, setFeedbackGiven] = useState<{ [id: string]: 'yes' | 'no' }>({});
  const credits = useAICredits({ primaryProcess: 'summarize' });
  const processCosts = useAICreditStore((s) => s.processCosts);
  const creditCostTiers = buildCreditCostTiers(processCosts);
  const creditPlanTiers = [
    {
      id: 'guest',
      name: 'Guest Trial',
      allowance: '1 Free Run',
      subtitle: '1 AI run or 1 upload + 1 Q&A',
    },
    ...SUBSCRIPTION_PLANS.map((plan) => ({
      id: plan.id,
      name: plan.name,
      allowance:
        plan.limits.ai_requests_per_month === -1
          ? plan.id === 'enterprise'
            ? 'Unlimited VIP'
            : 'Unlimited'
          : `${plan.limits.ai_requests_per_month} / mo`,
      subtitle: plan.price === 0 ? 'Free on sign-up' : `₹${plan.price}/month`,
    })),
  ];
  const handleFeedback = (articleId: string, value: 'yes' | 'no') => {
    setFeedbackGiven((prev) => ({ ...prev, [articleId]: value }));
    if (value === 'yes') {
      toast.success('Thanks for your feedback!');
    } else {
      toast("Thanks for letting us know, we'll improve it!", {
        icon: '💡',
      });
    }
  };

  const creditGuideCard: Article = {
    ...AI_CREDIT_GUIDE_ARTICLE,
    featured: true,
    ctaLabel: 'Read Credit Guide',
  };
  const allGuides: Article[] = [creditGuideCard, ...KNOWLEDGE_ARTICLES];

  // Lock body scroll and handle Escape key while guide modal is open
  useEffect(() => {
    if (activeArticle) {
      document.body.style.overflow = 'hidden';
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') setActiveArticle(null);
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => {
        document.body.style.overflow = '';
        window.removeEventListener('keydown', handleKeyDown);
      };
    } else {
      document.body.style.overflow = '';
    }
  }, [activeArticle]);

  return (
    <div className="pt-[68px] sm:pt-[76px] pb-6 sm:pb-10 px-4 sm:px-6">
      <SeoHead
        title="Help & Knowledge Base | ConvertXAI"
        description="Browse comprehensive guides, tutorials, AI credit system details, API docs, and troubleshooting answers for ConvertXAI's 72+ file conversion and AI intelligence tools."
        canonicalPath="/help"
        keywords="ConvertXAI help, knowledge base, AI credits, credit system, PDF tutorials, OCR guide, API docs, document converter support"
      />

      <div className="max-w-6xl mx-auto space-y-8 sm:space-y-10">
        {/* Hero Section */}
        <div className="text-center max-w-3xl mx-auto space-y-3 sm:space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold text-brand-700 dark:text-brand-300 bg-brand-50 dark:bg-brand-950/60 border border-brand-200 dark:border-brand-800 shadow-xs">
            <HelpCircle className="w-4 h-4 text-brand-600 dark:text-brand-400" />
            <span>ConvertXAI Help Center & Knowledge Base</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-black text-slate-900 dark:text-white tracking-tight leading-tight">
            How can we <span className="gradient-text">help you</span> today?
          </h1>
          <p className="text-slate-600 dark:text-slate-300 text-sm sm:text-lg leading-relaxed">
            Browse our curated guides, tutorials, and step-by-step documentation to get the most out of ConvertXAI.
          </p>
        </div>

        {/* Articles & Guides Grid (including Process-Based AI Credits guide) */}
        <div className="grid md:grid-cols-2 gap-5 sm:gap-6">
          {allGuides.map((article) => {
            const isCreditGuide = article.id === AI_CREDIT_GUIDE_ARTICLE.id;
            return (
              <div
                key={article.id}
                id={isCreditGuide ? 'ai-credit-system' : undefined}
                data-testid={isCreditGuide ? 'kb-credit-system-section' : undefined}
                onClick={() => setActiveArticle(article)}
                tabIndex={0}
                role="button"
                aria-label={isCreditGuide ? 'Read Credit Guide: Process-Based AI Credits' : `Read Guide: ${article.title}`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveArticle(article);
                  }
                }}
                className={`group p-5 sm:p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-brand-500 dark:hover:border-brand-500 shadow-xs hover:shadow-xl transition-all cursor-pointer flex flex-col justify-between ${
                  article.featured ? 'md:col-span-2' : ''
                }`}
              >
                <div className="space-y-2.5 sm:space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="px-2.5 py-1 rounded-full font-semibold uppercase tracking-wider text-[10px] bg-brand-50 dark:bg-brand-950/80 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-800 whitespace-nowrap">
                      {isCreditGuide ? 'AI Credits & Billing' : article.category}
                    </span>
                    <span className="text-slate-400 font-medium shrink-0 whitespace-nowrap">{article.readTime}</span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white group-hover:text-brand-600 transition-colors">
                    {isCreditGuide ? 'Process-Based AI Credits' : article.title}
                  </h3>
                  <p className={`text-sm text-slate-600 dark:text-slate-300 leading-relaxed ${article.featured ? '' : 'line-clamp-2'}`}>
                    {article.summary}
                  </p>
                </div>

                <div className="pt-3.5 mt-3.5 sm:pt-4 sm:mt-4 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {article.tags.slice(0, 3).map((tag, idx) => (
                      <span
                        key={tag}
                        className={`text-[11px] font-medium text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md whitespace-nowrap ${
                          idx >= 2 ? 'hidden sm:inline-block' : ''
                        }`}
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                  <div className="inline-flex items-center gap-1 text-xs font-bold text-brand-600 dark:text-brand-400 group-hover:translate-x-1 transition-transform whitespace-nowrap shrink-0">
                    <BookOpen className="w-3.5 h-3.5 shrink-0" />
                    <span>{article.ctaLabel || 'Read Guide'}</span>
                    <ChevronRight className="w-4 h-4 shrink-0" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Direct Support & Quick Contact Card */}
        <div className="bg-gradient-to-r from-brand-900 via-slate-900 to-slate-900 rounded-3xl p-8 sm:p-10 border border-brand-800/50 text-white shadow-2xl relative overflow-hidden">
          <div className="max-w-2xl space-y-4 relative z-10">
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-brand-500/20 text-brand-300 border border-brand-500/30">
              Need personalized assistance?
            </span>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
              Can't find the answers you're looking for?
            </h2>
            <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
              Our engineering team and 24/7 technical support specialists are here to help. Reach out with bug reports, API integration questions, or custom enterprise requirements.
            </p>
            <div className="flex items-center gap-4 pt-2 flex-wrap">
              <Link
                to="/contact"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-white text-slate-900 font-bold text-sm hover:bg-slate-100 transition-all shadow-lg"
              >
                <span>Contact Engineering Support</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Article Detail Drawer / Modal rendered directly into body via Portal */}
      {activeArticle &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-article-title"
            className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-5 md:p-6 animate-fadeIn"
          >
            {/* Dark Backdrop covering entire window including navbar */}
            <div
              className="fixed inset-0 bg-slate-950/80 backdrop-blur-md transition-opacity"
              onClick={() => setActiveArticle(null)}
              aria-hidden="true"
            />

            {/* Modal Card */}
            <div
              className="relative z-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl max-w-4xl w-full max-h-[85vh] flex flex-col overflow-hidden my-auto"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="px-5 py-4 sm:px-6 sm:py-5 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-4 shrink-0 bg-white dark:bg-slate-900">
                <div className="space-y-1.5 min-w-0 pr-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-red-50 dark:bg-red-950/80 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900">
                      {activeArticle.category.toUpperCase()}
                    </span>
                    <span className="text-xs text-slate-400 font-medium">• {activeArticle.readTime}</span>
                  </div>
                  <h2 id="modal-article-title" className="text-lg sm:text-xl md:text-2xl font-black text-slate-900 dark:text-white leading-tight">
                    {activeArticle.title}
                  </h2>
                </div>
                <button
                  onClick={() => setActiveArticle(null)}
                  aria-label="Close article modal"
                  className="shrink-0 p-2 rounded-xl text-red-500 hover:text-red-600 dark:text-red-400 dark:hover:text-red-300 hover:bg-red-500/10 dark:hover:bg-red-500/20 border border-red-200/50 dark:border-red-900/50 transition-all cursor-pointer"
                >
                  <X className="w-5 h-5 text-red-500 dark:text-red-400 stroke-[2.5]" />
                </button>
              </div>

              {/* Content Body - Smooth scroll without cutoff */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-4 text-slate-700 dark:text-slate-300 text-sm leading-relaxed [scrollbar-width:thin] [scrollbar-color:#cbd5e1_transparent] dark:[scrollbar-color:#475569_transparent]">
                <p className="font-medium text-slate-800 dark:text-slate-200 text-sm sm:text-base leading-relaxed">
                  {activeArticle.content.overview}
                </p>

                {activeArticle.content.steps && (
                  <div className="space-y-2.5 bg-slate-50 dark:bg-slate-800/60 p-4 sm:p-5 rounded-2xl border border-slate-200/80 dark:border-slate-700/80">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Step-by-Step Instructions
                    </h4>
                    <ol className="space-y-2 list-decimal list-inside text-xs sm:text-sm text-slate-800 dark:text-slate-200 font-medium">
                      {activeArticle.content.steps.map((step, idx) => (
                        <li key={idx} className="leading-relaxed">
                          <span className="text-slate-700 dark:text-slate-300">{step}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                {activeArticle.id === AI_CREDIT_GUIDE_ARTICLE.id && (
                  <div className="space-y-4">
                    {/* Live Credit Balance Summary */}
                    <AICreditTrackerBanner
                      isGuest={credits.isGuest}
                      planName={credits.planName}
                      isUnlimited={credits.isUnlimited}
                      creditsUsed={credits.creditsUsed}
                      creditsLimit={credits.creditsLimit}
                      creditsRemaining={credits.creditsRemaining}
                      primaryCost={credits.primaryCost}
                      freeCreditsOnSignup={credits.freeCreditsOnSignup}
                      guestTrial={credits.guestTrial}
                      supportsUploadAndQa
                      compact
                    />

                    {/* Per-Process Credit Cost Tiers */}
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Credit Cost by AI Process Tier
                        </h4>
                        <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                          Standard PDF, OCR &amp; Media tools cost <strong className="font-bold">0 AI credits</strong>
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {creditCostTiers.map((tier) => (
                          <div
                            key={tier.tierLabel}
                            className="rounded-2xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/90 dark:border-slate-700/80 p-3.5 space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                                {tier.tierLabel}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] font-black border whitespace-nowrap ${tier.badgeClass}`}
                              >
                                {tier.credits} {tier.credits === 1 ? 'Credit' : 'Credits'}
                              </span>
                            </div>
                            <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                              {tier.items.map((item) => (
                                <li key={item} className="flex items-start gap-1.5">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                                  <span>{item}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Monthly Plan Allowances */}
                    <div className="space-y-2">
                      <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Monthly AI Credit Allowances by Plan
                      </h4>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        {creditPlanTiers.map((tier) => {
                          const isActive = credits.plan.toLowerCase() === tier.id;
                          return (
                            <div
                              key={tier.id}
                              className={`rounded-xl p-3 border text-left transition-colors ${
                                isActive
                                  ? 'bg-brand-50/80 dark:bg-brand-950/50 border-brand-300 dark:border-brand-700'
                                  : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                  {tier.name}
                                </span>
                                {isActive && (
                                  <span className="text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-brand-600 text-white">
                                    Active
                                  </span>
                                )}
                              </div>
                              <div className="text-sm font-black text-brand-600 dark:text-brand-400 mt-1">
                                {tier.allowance}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                {tier.subtitle}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {activeArticle.content.codeSnippet && (
                  <div className="space-y-2">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Example cURL Command
                    </h4>
                    <pre className="p-3.5 bg-slate-950 text-indigo-300 rounded-xl font-mono text-xs overflow-x-auto border border-slate-800">
                      <code>{activeArticle.content.codeSnippet}</code>
                    </pre>
                  </div>
                )}

                {activeArticle.content.tips && (
                  <div className="space-y-2 border-l-4 border-emerald-500 pl-4 py-2 bg-emerald-50/60 dark:bg-emerald-950/30 rounded-r-xl">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                      Pro Tips & Best Practices
                    </h4>
                    <ul className="space-y-1.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                      {activeArticle.content.tips.map((tip, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                          <span>{tip}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Dedicated Sticky Footer */}
              <div className="px-5 py-3.5 sm:px-6 sm:py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/90 backdrop-blur-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap min-w-0">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 hidden sm:inline whitespace-nowrap">
                    Was this article helpful?
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => handleFeedback(activeArticle.id, 'yes')}
                      aria-label="Mark article as helpful"
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer whitespace-nowrap ${
                        feedbackGiven[activeArticle.id] === 'yes'
                          ? 'bg-emerald-50 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 border-emerald-300 dark:border-emerald-700 shadow-xs'
                          : 'border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <ThumbsUp className="w-3.5 h-3.5" />
                      <span>Yes</span>
                    </button>
                    <button
                      onClick={() => handleFeedback(activeArticle.id, 'no')}
                      aria-label="Mark article as not helpful"
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer whitespace-nowrap ${
                        feedbackGiven[activeArticle.id] === 'no'
                          ? 'bg-rose-50 dark:bg-rose-950/80 text-rose-600 dark:text-rose-400 border-rose-300 dark:border-rose-700 shadow-xs'
                          : 'border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <ThumbsDown className="w-3.5 h-3.5" />
                      <span>No</span>
                    </button>
                  </div>

                  {/* Reaction message directly at the side */}
                  {feedbackGiven[activeArticle.id] === 'yes' && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/80 px-2.5 py-1 rounded-lg border border-emerald-200 dark:border-emerald-800 animate-fade-in shadow-2xs whitespace-nowrap shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      Thanks for your feedback!
                    </span>
                  )}
                  {feedbackGiven[activeArticle.id] === 'no' && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/80 px-2.5 py-1 rounded-lg border border-amber-200 dark:border-amber-800 animate-fade-in shadow-2xs whitespace-nowrap shrink-0">
                      Thanks, we'll improve it!
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2.5 shrink-0 sm:ml-auto justify-end">
                  {activeArticle.toolUrl && (
                    <Link
                      to={activeArticle.toolUrl}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-semibold text-xs sm:text-sm transition-all shadow-md shadow-red-500/20 whitespace-nowrap"
                    >
                      <span>{activeArticle.toolLabel || 'Open Tool'}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                  )}
                  <button
                    onClick={() => setActiveArticle(null)}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold text-xs sm:text-sm transition-all whitespace-nowrap cursor-pointer"
                  >
                    Close Guide
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export default KnowledgeBasePage;
