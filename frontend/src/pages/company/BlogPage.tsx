// ConvertXAI — BlogPage
import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { BookOpen, ArrowRight } from 'lucide-react';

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
      'At ConvertXAI, our chunking pipeline preserves table boundaries, headings, and page coordinates so citations can pinpoint the exact page and paragraph where answers originate.',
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
      'ConvertXAI implements a zero-retention policy. Temporary upload directories are isolated per session, files are stored with randomly generated cryptographic tokens, and automated cleanup daemons purge expired files after 24 hours.',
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
    id: 'ai-document-intelligence',
    title: 'Extracting High-Fidelity Insights from Complex Documents with AI Vision',
    category: 'Tutorial',
    readTime: '4 min read',
    date: 'Jun 2026',
    snippet: 'Enhancing skewed, low-contrast, and multi-lingual documents with multi-modal AI vision to achieve 99%+ understanding across 8 Indian languages.',
    content: [
      'Standard neural engines struggle with mobile camera photos of paper documents. We implement pre-processing filters including adaptive binarization, skew correction, and morphological noise removal.',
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
      'At ConvertXAI, your privacy is our top priority. We believe that your documents belong to you, and our role is strictly to facilitate the processing and transformation of your data securely.',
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
    snippet: 'Understand your rights as a user of ConvertXAI, including data ownership, account management, and acceptable use.',
    content: [
      'By using ConvertXAI, you agree to our Terms of Service. These terms are designed to ensure a safe and reliable environment for all users.',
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
      'The ConvertXAI platform, including its software, UI design, logo, and original content, is protected by copyright and intellectual property laws.',
      'Users are not permitted to reverse-engineer our backend APIs or scrape our frontend interfaces for commercial reproduction.',
      'If you believe that your copyrighted work has been improperly processed or hosted on our platform, please submit a DMCA takedown request to our legal department.',
      'For enterprise licensing or white-labeling our technology, please contact our enterprise sales team.'
    ],
  },
];

export const BlogPage: React.FC = () => {
  const [selectedPost, setSelectedPost] = useState<BlogPost | null>(null);

  return (
    <div className="pt-20 pb-16 md:pb-8 px-4 sm:px-6 relative z-30">
      <div className="max-w-5xl mx-auto space-y-8 sm:space-y-10">
        {/* Hero */}
        <div className="text-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold text-accent-700 bg-accent-50 border border-accent-200 mb-4 shadow-xs">
            <BookOpen className="w-3.5 h-3.5 text-accent-600" />
            <span>Engineering & Product Insights</span>
          </div>
          <h1 className="text-4xl sm:text-6xl font-black text-slate-900 dark:text-white tracking-tight mb-4">
            ConvertXAI <span className="gradient-text">Blog</span>
          </h1>
          <p className="text-slate-600 dark:text-slate-300 text-base sm:text-lg max-w-xl mx-auto leading-relaxed font-medium">
            Deep dives into AI document analysis, media processing, privacy architectures, and performance engineering.
          </p>
        </div>

        {/* Post Grid */}
        <div className="grid md:grid-cols-2 gap-6">
          {BLOG_POSTS.map((post) => (
            <div
              key={post.id}
              className="glass-card rounded-2xl p-6 border border-slate-200/80 dark:border-slate-800 hover:border-brand-400/80 dark:hover:border-brand-500/80 transition-all flex flex-col justify-between cursor-pointer group bg-white/95 dark:bg-slate-900/95 shadow-md hover:shadow-lg"
              onClick={() => setSelectedPost(post)}
            >
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-3">
                  <span className="px-2.5 py-1 rounded-md bg-brand-50 dark:bg-brand-950/60 border border-brand-200 dark:border-brand-800 font-bold text-brand-700 dark:text-brand-300">
                    {post.category}
                  </span>
                  <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 font-mono text-xs">
                    <span>{post.date}</span>
                    <span>•</span>
                    <span>{post.readTime}</span>
                  </div>
                </div>
                <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white mb-3 group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors leading-snug">
                  {post.title}
                </h3>
                <p className="text-slate-600 dark:text-slate-300 text-sm leading-relaxed mb-6">
                  {post.snippet}
                </p>
              </div>

              <div className="flex items-center text-xs font-bold text-brand-600 dark:text-brand-400 group-hover:translate-x-1 transition-transform">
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
              className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
              onClick={() => setSelectedPost(null)}
            >
              <motion.div
                initial={{ scale: 0.95, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.95, y: 20 }}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 sm:p-8 shadow-2xl relative text-slate-900 dark:text-slate-100"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-4 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <span className="px-2.5 py-1 rounded-md bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 font-bold border border-brand-200 dark:border-brand-800">
                    {selectedPost.category}
                  </span>
                  <div className="flex items-center gap-3">
                    <span>{selectedPost.readTime}</span>
                    <button
                      onClick={() => setSelectedPost(null)}
                      className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 text-lg font-bold"
                    >
                      ✕
                    </button>
                  </div>
                </div>

                <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white mb-6 leading-tight">
                  {selectedPost.title}
                </h2>

                <div className="space-y-4 text-slate-700 dark:text-slate-300 text-sm sm:text-base leading-relaxed">
                  {selectedPost.content.map((p, idx) => (
                    <p key={idx}>{p}</p>
                  ))}
                </div>

                <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800 flex justify-end">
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

export default BlogPage;
