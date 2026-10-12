import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
  FileText, Brain,
  ArrowRight, Sparkles, Search, X, RotateCcw, ChevronDown
} from 'lucide-react';
import {
  TOOL_CATEGORIES,
  filterTools,
  getCategorySearchHint,
} from '@/utils/tools';

// ─── Main Unified Hero & Tools Section ────────────────────────────────────────

const HeroAndToolsSection: React.FC = () => {
  const [activeCategory, setActiveCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const navigate = useNavigate();

  const currentCategory = useMemo(() => {
    return TOOL_CATEGORIES.find((c) => c.id === activeCategory) || TOOL_CATEGORIES[0];
  }, [activeCategory]);

  const filteredTools = useMemo(() => {
    return filterTools(activeCategory, searchQuery);
  }, [activeCategory, searchQuery]);

  return (
    <section className="relative pt-20 sm:pt-24 md:pt-28 pb-12 sm:pb-16 overflow-x-hidden hero-pattern">
      <div className="hero-glow w-72 sm:w-96 h-72 sm:h-96 bg-brand-500/15 top-16 left-1/4 -translate-x-1/2" />
      <div className="hero-glow w-64 sm:w-80 h-64 sm:h-80 bg-accent-500/10 top-32 right-1/4 translate-x-1/2" />

      <div className="relative max-w-7xl mx-auto px-3 sm:px-4 md:px-6">
        {/* Centered Hero Header */}
        <div className="max-w-4xl mx-auto text-center mb-6 sm:mb-10">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider text-brand-600 bg-brand-50 border border-brand-200/80 mb-4 shadow-2xs"
          >
            <Sparkles className="w-3.5 h-3.5 text-brand-500" />
            <span>ConvertX AI Platform</span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08 }}
            className="hero-title font-black tracking-tight text-slate-900 mb-4"
          >
            Every tool you need to <span className="gradient-text">work with files</span> in one place
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.14 }}
            className="text-slate-600 text-sm sm:text-base md:text-lg max-w-3xl mx-auto font-normal leading-relaxed"
          >
            Every tool you need to use and convert files, at your fingertips. All are 100% FREE and easy to use! Merge, split, compress, convert, rotate, sign, unlock and edit files with just a few clicks.
          </motion.p>
        </div>

        {/* Unified Search & Category Controls — In one fixed row, no numbers, zero cutting */}
        <div className="w-full max-w-6xl mx-auto mb-8">
          {/* Category Filter Pills (Guaranteed single row, zero clipping, centered on desktop) */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.18 }}
            className="w-full overflow-x-auto no-scrollbar py-2.5 px-3 sm:px-6 mb-4"
          >
            <div className="flex items-center justify-start md:justify-center min-w-max mx-auto gap-2 sm:gap-2.5">
              {TOOL_CATEGORIES.map((cat) => {
                const isActive = activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    id={`cat-btn-${cat.id}`}
                    onClick={() => setActiveCategory(cat.id)}
                    className={`inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-200 cursor-pointer select-none shrink-0 whitespace-nowrap ${isActive
                        ? 'bg-blue-600 text-white shadow-md shadow-blue-500/25 border border-blue-600 ring-2 ring-blue-500/25 scale-[1.02]'
                        : 'bg-white text-slate-700 hover:text-slate-950 hover:bg-slate-50 border border-slate-200/90 shadow-2xs hover:border-slate-300'
                      }`}
                  >
                    <span className="text-base sm:text-lg leading-none">{cat.icon}</span>
                    <span>{cat.label}</span>
                  </button>
                );
              })}
            </div>
          </motion.div>

          {/* Connected Search Input */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.22 }}
            className="relative max-w-xl mx-auto"
          >
            <div className="flex items-center bg-white border border-slate-200/90 hover:border-slate-300 focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-500/15 rounded-2xl px-4 py-2.5 shadow-xs transition-all">
              <Search className="w-4 h-4 text-slate-400 mr-2.5 flex-shrink-0" />
              <input
                id="tool-search"
                type="text"
                placeholder={
                  activeCategory === 'all'
                    ? 'Search all 50+ tools (e.g. Merge, Convert, Sign, JPG, MP3)...'
                    : `Search ${currentCategory.label} tools (e.g. ${getCategorySearchHint(activeCategory)})...`
                }
                className="w-full bg-transparent text-slate-900 placeholder-slate-400 text-xs sm:text-sm focus:outline-none min-w-0 font-medium"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="p-1 text-slate-400 hover:text-slate-600 rounded-md transition-colors flex-shrink-0"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <div className="ml-2 pl-2.5 border-l border-slate-200 text-[11px] font-semibold text-slate-400 flex-shrink-0 hidden sm:block whitespace-nowrap">
                {filteredTools.length} {filteredTools.length === 1 ? 'tool' : 'tools'}
              </div>
            </div>
          </motion.div>

          {/* Active Filter Connection Status Bar */}
          {(activeCategory !== 'all' || searchQuery.trim()) && (
            <motion.div
              initial={{ opacity: 0, y: -5 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-center justify-between mt-3 px-3 max-w-xl mx-auto text-xs text-slate-500"
            >
              <span className="font-medium">
                Showing <strong className="text-slate-900 font-bold">{filteredTools.length}</strong> {filteredTools.length === 1 ? 'tool' : 'tools'}
                {activeCategory !== 'all' && <> in <span className="text-blue-600 font-semibold">{currentCategory.label}</span></>}
                {searchQuery.trim() && <> matching "<span className="text-slate-800 font-semibold">{searchQuery}</span>"</>}
              </span>
              <button
                type="button"
                onClick={() => {
                  setActiveCategory('all');
                  setSearchQuery('');
                }}
                className="text-blue-600 hover:text-blue-800 font-semibold hover:underline cursor-pointer ml-3 flex items-center gap-1 flex-shrink-0"
              >
                <RotateCcw className="w-3 h-3" />
                Reset filters
              </button>
            </motion.div>
          )}
        </div>

        {/* Tool Cards Grid — 2 col on mobile, up to 4 on xl */}
        {filteredTools.length > 0 ? (
          <div className="tools-display-grid">
            {filteredTools.map((tool, i) => (
              <motion.div
                key={tool.id}
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(i * 0.015, 0.3) }}
                className="tool-card group cursor-pointer p-4 rounded-2xl bg-white border border-slate-200/90 hover:border-brand-500/50 hover:shadow-md shadow-xs transition-all flex flex-col justify-between"
                onClick={() => navigate(tool.route)}
              >
                <div className="flex items-start gap-3 mb-2">
                  <div className="w-10 h-10 rounded-xl bg-slate-50 flex items-center justify-center text-xl flex-shrink-0 border border-slate-100 mt-0.5">
                    {tool.icon}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <h3 className="font-bold text-slate-900 text-sm truncate group-hover:text-brand-600 transition-colors">
                        {tool.title}
                      </h3>
                      {tool.isNew && (
                        <span className="badge badge-info text-[10px] px-1.5 py-0.2">New</span>
                      )}
                    </div>
                    <p className="text-slate-500 text-xs line-clamp-2 mt-0.5 leading-relaxed">
                      {tool.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-500 pt-2.5 mt-2 border-t border-slate-100">
                  <span className="font-mono uppercase text-[10px] tracking-wider text-slate-400 bg-slate-50 px-2 py-0.5 rounded-md border border-slate-100">
                    {tool.acceptedFormats[0] || 'any'}
                  </span>
                  <span className="text-brand-600 font-semibold flex items-center gap-1 group-hover:translate-x-0.5 transition-transform text-xs">
                    Open <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </motion.div>
            ))}
          </div>
        ) : (
          <div className="text-center py-16 px-4 bg-white/70 backdrop-blur-xs rounded-2xl border border-dashed border-slate-200 max-w-xl mx-auto">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-3 shadow-xs">
              <Search className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-1">No matching tools found</h3>
            <p className="text-xs sm:text-sm text-slate-500 mb-5">
              {activeCategory !== 'all'
                ? `No tools in "${currentCategory.label}" matched "${searchQuery}".`
                : `No tools matched your search query "${searchQuery}".`}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {activeCategory !== 'all' && (
                <button
                  type="button"
                  onClick={() => setActiveCategory('all')}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 text-white shadow-xs hover:bg-blue-700 transition cursor-pointer"
                >
                  Search in All Categories
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setActiveCategory('all');
                  setSearchQuery('');
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 transition cursor-pointer"
              >
                Clear All Filters
              </button>
            </div>
          </div>
        )}

        {/* View all tools link if filtered */}
        {activeCategory !== 'all' && (
          <div className="text-center mt-8">
            <button
              onClick={() => {
                setActiveCategory('all');
                setSearchQuery('');
              }}
              className="btn-secondary text-xs px-5 py-2 inline-flex items-center gap-1.5 rounded-xl cursor-pointer"
            >
              Show All 50+ Tools <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
};

// ─── AI Highlights Section ───────────────────────────────────────────────────

const AISection: React.FC = () => {
  const navigate = useNavigate();

  const aiTools = [
    {
      title: 'Ask Your Document',
      desc: 'Chat with any document using AI and page citations.',
      icon: <Brain className="w-5 h-5 text-brand-500" />,
      route: '/tools/ai/ask-document',
    },
    {
      title: 'Invoice AI Extractor',
      desc: 'Extract structured vendor, line items, and totals automatically.',
      icon: <FileText className="w-5 h-5 text-emerald-600" />,
      route: '/tools/ai/invoice',
    },
    {
      title: 'Document Summarizer',
      desc: 'Get quick key points and summaries from long documents.',
      icon: <Sparkles className="w-5 h-5 text-amber-500" />,
      route: '/tools/ai/summarize',
    },
    {
      title: 'AI Document Analyser',
      desc: 'Interactive split-view document reader, Q&A assistant and  summarizer.',
      icon: <Sparkles className="w-5 h-5 text-indigo-500" />,
      route: '/tools/ai/analyzer',
    },
  ];

  return (
    <section id="ai-features" className="py-16 px-4 bg-slate-50/60 border-y border-slate-200">
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-8">
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mb-1.5">
            AI <span className="gradient-text">Intelligence</span>
          </h2>
          <p className="text-slate-500 text-xs sm:text-sm max-w-md mx-auto">
            Extract insights and answers directly from your files.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 gap-3.5">
          {aiTools.map((t) => (
            <div
              key={t.title}
              onClick={() => navigate(t.route)}
              className="glass-card cursor-pointer p-4 rounded-2xl hover:border-brand-500/40 transition-all flex items-start gap-3.5 bg-white border border-slate-200 shadow-xs"
            >
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex-shrink-0">
                {t.icon}
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-bold text-slate-900 text-sm mb-1">{t.title}</h3>
                <p className="text-slate-500 text-xs leading-relaxed mb-2">{t.desc}</p>
                <span className="text-brand-600 text-xs font-semibold inline-flex items-center gap-1">
                  Try Tool <ArrowRight className="w-3 h-3" />
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

// ─── How It Works Section ───────────────────────────────────────────────────

const HowItWorksSection: React.FC = () => {
  const steps = [
    {
      title: "1. Upload Your File",
      desc: "Simply drag and drop your document, image, or media file into our secure, intuitive upload zone.",
      img: "/steps/step_1.jpg",
    },
    {
      title: "2. Process & Convert",
      desc: "Select from over 50+ AI-powered tools to instantly convert, compress, edit, or analyze your file.",
      img: "/steps/step_2.jpg",
    },
    {
      title: "3. Download Instantly",
      desc: "Grab your perfectly processed file in seconds. All original formatting and quality are perfectly preserved.",
      img: "/steps/step_3.jpg",
    },
  ];

  return (
    <section className="py-24 relative z-10 bg-slate-50 border-t border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="text-center mb-16">
          <h2 className="text-3xl sm:text-4xl font-black text-slate-900 mb-4">How It <span className="gradient-text">Works</span></h2>
          <p className="text-slate-600 text-lg">Three simple steps to transform your files with our AI tools.</p>
        </div>
        <div className="grid md:grid-cols-3 gap-8 sm:gap-12">
          {steps.map((step, idx) => (
            <motion.div
              key={idx}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: idx * 0.2 }}
              className="group relative"
            >
              <div className="bg-white rounded-3xl overflow-hidden shadow-sm border border-slate-200 hover:shadow-xl hover:border-brand-300 transition-all duration-300 transform group-hover:-translate-y-2">
                <div className="aspect-[4/3] overflow-hidden relative bg-slate-100">
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-900/60 to-transparent z-10 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                  <img
                    src={step.img}
                    alt={step.title}
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                  {/* Floating Number */}
                  <div className="absolute top-4 left-4 z-20 w-10 h-10 bg-white/90 backdrop-blur-sm rounded-full flex items-center justify-center font-black text-brand-600 shadow-md border border-white/50">
                    {idx + 1}
                  </div>
                </div>
                <div className="p-6 sm:p-8">
                  <h3 className="text-xl font-bold text-slate-900 mb-3">{step.title}</h3>
                  <p className="text-slate-600 leading-relaxed text-sm sm:text-base">
                    {step.desc}
                  </p>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};

// ─── FAQ Section ─────────────────────────────────────────────────────────────

const FAQSection: React.FC = () => {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  const faqs = [
    {
      q: "What exactly is DocuFlow AI's document toolkit?",
      a: "It is an all-in-one, intelligent platform allowing you to seamlessly edit, convert, merge, compress, and analyze a wide variety of file types securely right from your browser."
    },
    {
      q: "Are there any hidden costs or subscription fees?",
      a: "No, our core conversion and editing utilities are completely free to use. We do not impose hidden charges or restrictive paywalls for standard document processing."
    },
    {
      q: "Which file formats are supported by your platform?",
      a: "We support an extensive array of file formats including PDF, Word (DOCX), Excel (XLSX), images (JPG, PNG), and media (MP3, MP4) for both input and output conversions."
    },
    {
      q: "Is it required to download a desktop application?",
      a: "Not at all! Our toolkit is entirely cloud-based. You can process, convert, and manage your files directly within your web browser without the need to install any heavy software."
    },
    {
      q: "Can I use these tools on my smartphone or tablet?",
      a: "Absolutely. Our platform is fully responsive and engineered to work flawlessly across desktops, laptops, tablets, and all modern mobile devices."
    },
    {
      q: "How do you ensure my original layout and formatting remain intact?",
      a: "We utilize advanced, enterprise-grade parsing engines that meticulously preserve your original fonts, margins, tables, and images during the entire conversion process."
    },
    {
      q: "Do you provide image and media processing tools as well?",
      a: "Yes, beyond traditional documents, we offer powerful utilities to convert, compress, and edit image files, as well as tools to extract and manipulate audio and video formats."
    },
    {
      q: "Is my data secure when uploaded for conversion?",
      a: "Security and privacy are our highest priorities. All files are transferred via secure, encrypted connections and are automatically purged from our temporary servers shortly after processing."
    }
  ];

  return (
    <section className="py-24 relative z-10 bg-white border-t border-slate-200">
      <div className="max-w-3xl mx-auto px-4 sm:px-6">
        <div className="text-center mb-12">
          <h2 className="text-3xl sm:text-4xl font-black text-slate-900 mb-4">Frequently Asked <span className="gradient-text">Questions</span></h2>
          <p className="text-slate-600 text-lg">Everything you need to know about our tools and services.</p>
        </div>
        <div className="space-y-4">
          {faqs.map((faq, idx) => (
            <div key={idx} className="bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden shadow-xs hover:shadow-sm transition-shadow">
              <button
                className="w-full text-left px-6 py-5 flex items-center justify-between font-bold text-slate-900 hover:text-brand-600 transition-colors focus:outline-none"
                onClick={() => setOpenIndex(openIndex === idx ? null : idx)}
              >
                <span className="pr-4">{faq.q}</span>
                <ChevronDown className={`w-5 h-5 text-slate-400 shrink-0 transition-transform duration-300 ${openIndex === idx ? 'rotate-180' : ''}`} />
              </button>
              <AnimatePresence>
                {openIndex === idx && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.3, ease: "easeInOut" }}
                  >
                    <div className="px-6 pb-5 text-slate-600 text-sm leading-relaxed border-t border-slate-200 pt-4">
                      {faq.a}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

// ─── Landing Page ─────────────────────────────────────────────────────────────

const LandingPage: React.FC = () => (
  <div className="min-h-screen">
    <HeroAndToolsSection />
    <AISection />
    <HowItWorksSection />
    <FAQSection />
  </div>
);

export default LandingPage;
