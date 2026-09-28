import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Zap, Lock, Shield, Heart } from 'lucide-react';
import { AnimatedVisitorCounter } from './AnimatedVisitorCounter';

interface FooterItem {
  label: string;
  to: string;
}

interface FooterColumn {
  title: string;
  links: FooterItem[];
}

const FOOTER_SECTIONS: FooterColumn[] = [
  {
    title: 'Tools',
    links: [
      { label: 'PDF Tools', to: '/tools?category=pdf' },
      { label: 'Image Tools', to: '/tools?category=image' },
      { label: 'Audio Tools', to: '/tools?category=audio' },
      { label: 'Video Tools', to: '/tools?category=video' },
      { label: 'OCR', to: '/tools/ocr' },
    ],
  },
  {
    title: 'AI Features',
    links: [
      { label: 'Ask Document', to: '/tools/ai/ask-document' },
      { label: 'Invoice AI', to: '/tools/ai/invoice' },
      { label: 'Resume AI', to: '/tools/ai/resume' },
      { label: 'Summarizer', to: '/tools/ai/summarize' },
      { label: 'Translator', to: '/tools/ai/translate' },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'Home', to: '/' },
      { label: 'About', to: '/about' },
      { label: 'Blog', to: '/blog' },
      { label: 'Pricing', to: '/pricing' },
      { label: 'Contact', to: '/contact' },
      { label: 'API Docs', to: '/docs' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { label: 'Privacy Policy', to: '/privacy' },
      { label: 'Terms of Service', to: '/terms' },
      { label: 'Refund Policy', to: '/refund' },
      { label: 'Cookie Policy', to: '/cookies' },
      { label: 'Accessibility', to: '/accessibility' },
    ],
  },
];

export const Footer: React.FC = () => {
  const location = useLocation();

  // Do not render footer on dashboard or standalone auth pages
  if (
    location.pathname.startsWith('/dashboard') ||
    location.pathname === '/login' ||
    location.pathname === '/register' ||
    location.pathname === '/tools/ai/analyzer' ||
    location.pathname === '/ai-analyser' ||
    location.pathname === '/ai-analyzer'
  ) {
    return null;
  }

  return (
    <footer className="border-t border-slate-200/90 py-10 sm:py-12 px-4 bg-white/80 backdrop-blur-md relative z-20 overflow-x-hidden">
      <div className="max-w-7xl mx-auto">
        {/* Responsive footer grid: 2-col on mobile → 6-col on md */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-6 sm:gap-8 mb-10 sm:mb-12">
          {/* Brand Info — spans 2 cols on mobile, 2 cols on md */}
          <div className="col-span-2 sm:col-span-3 md:col-span-2">
            <Link to="/" className="flex items-center gap-2 mb-4 group w-fit">
              <div className="w-8 h-8 flex-shrink-0 rounded-lg bg-gradient-to-br from-brand-500 to-accent-500 flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                <Zap className="w-4 h-4 text-white" fill="white" />
              </div>
              <span className="font-black text-lg text-slate-900">
                DocuFlow <span className="gradient-text">AI</span>
              </span>
            </Link>
            <p className="text-slate-500 text-sm leading-relaxed max-w-xs">
              Convert • Edit • Cut • Compress • Understand. The all-in-one AI document platform.
            </p>
            <div className="mt-5">
              <AnimatedVisitorCounter />
            </div>
          </div>

          {/* Navigation Columns */}
          {FOOTER_SECTIONS.map((col) => (
            <div key={col.title} className="min-w-0">
              <h4 className="font-semibold text-slate-900 mb-3 text-sm tracking-wide">{col.title}</h4>
              <ul className="space-y-2">
                {col.links.map((item) => (
                  <li key={item.label}>
                    <Link
                      to={item.to}
                      className="text-slate-500 text-sm hover:text-blue-600 transition-colors duration-150 inline-block py-0.5 hover:translate-x-0.5 transform"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Bottom Bar */}
        <div className="border-t border-slate-200 pt-6 flex flex-col md:flex-row items-center justify-between gap-4 text-slate-500 text-sm">
          <div className="flex flex-col sm:flex-row items-center gap-3 text-center sm:text-left">
            <p className="whitespace-nowrap">© {new Date().getFullYear()} DocuFlow AI. All rights reserved.</p>
            <span className="hidden sm:inline text-slate-300">•</span>
            <div
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-orange-50 via-white to-emerald-50 border border-slate-200/90 text-slate-700 text-xs font-semibold shadow-2xs hover:shadow-xs hover:border-rose-300 transition-all cursor-default group whitespace-nowrap"
              title="Crafted with Love from India 🇮🇳"
            >
              <span className="text-slate-600">Made with</span>
              <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500 animate-pulse group-hover:scale-125 transition-transform inline-block" />
              <span className="bg-gradient-to-r from-orange-600 via-slate-800 to-emerald-600 bg-clip-text text-transparent font-bold">
                in India
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-5 text-xs text-slate-500">
            <div className="flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-blue-600 flex-shrink-0" />
              <span>Enterprise-grade security</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-purple-600 flex-shrink-0" />
              <span>SOC2 ready architecture</span>
            </div>
            <button
              onClick={() => { localStorage.removeItem('docuflow_cookie_consent'); window.location.reload(); }}
              className="flex items-center gap-1.5 hover:text-indigo-600 transition-colors min-h-[44px] sm:min-h-0"
              aria-label="Manage cookie settings"
            >
              <span>🍪 Cookie Settings</span>
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
