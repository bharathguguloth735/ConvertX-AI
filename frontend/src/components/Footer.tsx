import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Zap, Heart } from 'lucide-react';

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
    location.pathname === '/register'
  ) {
    return null;
  }

  return (
    <footer className="w-full border-t border-slate-200/80 bg-white text-slate-800 pt-12 pb-8 px-4 sm:px-6 lg:px-8 relative z-20">
      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-2 md:grid-cols-6 gap-8 lg:gap-10 mb-12">
          {/* Brand Info */}
          <div className="col-span-2">
            <Link to="/" className="flex items-center gap-2.5 mb-3 group inline-flex">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
                <Zap className="w-5 h-5 text-white" fill="white" />
              </div>
              <span className="font-black text-xl tracking-tight text-slate-900">
                DocuFlow <span className="bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">AI</span>
              </span>
            </Link>
            <p className="text-slate-600 text-sm leading-relaxed max-w-sm mb-4">
              Convert • Edit • Cut • Compress • Understand. The all-in-one AI document platform.
            </p>
          </div>

          {/* Navigation Columns: Tools, AI Features, Company, Legal */}
          {FOOTER_SECTIONS.map((col) => (
            <div key={col.title} className="col-span-1">
              <h4 className="font-bold text-slate-900 mb-3.5 text-base tracking-tight">{col.title}</h4>
              <ul className="space-y-2.5">
                {col.links.map((item) => (
                  <li key={item.label}>
                    <Link
                      to={item.to}
                      className="text-slate-600 text-sm hover:text-indigo-600 transition-colors duration-150 inline-block py-0.5 hover:translate-x-0.5 transform"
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
        <div className="border-t border-slate-200/80 pt-6 flex flex-col md:flex-row items-center justify-between gap-4 text-slate-500 text-sm">
          <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-4">
            <p>© {new Date().getFullYear()} DocuFlow AI. All rights reserved.</p>
            <div className="hidden sm:block text-slate-300">•</div>
            <div className="inline-flex items-center gap-1.5 text-xs text-slate-600">
              <span>Made with</span>
              <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500 animate-pulse inline-block" />
              <span className="bg-gradient-to-r from-orange-600 via-slate-800 to-emerald-600 bg-clip-text text-transparent font-bold">
                in India
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              try {
                localStorage.removeItem('docuflow_cookie_consent');
                window.dispatchEvent(new Event('docuflow_open_cookie_banner'));
              } catch { }
            }}
            className="flex items-center gap-1.5 hover:text-indigo-600 transition-colors cursor-pointer text-slate-500 text-xs"
            aria-label="Manage cookie settings"
          >
          </button>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
