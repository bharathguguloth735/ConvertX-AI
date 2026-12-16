import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface FooterItem {
  key: string;
  defaultLabel: string;
  to: string;
}

interface FooterColumn {
  titleKey: string;
  defaultTitle: string;
  links: FooterItem[];
}

const FOOTER_SECTIONS: FooterColumn[] = [
  {
    titleKey: 'toolsCol',
    defaultTitle: 'Tools',
    links: [
      { key: 'pdfTools', defaultLabel: 'PDF Tools', to: '/tools?category=pdf' },
      { key: 'imageTools', defaultLabel: 'Image Tools', to: '/tools?category=image' },
      { key: 'audioTools', defaultLabel: 'Audio Tools', to: '/tools?category=audio' },
      { key: 'videoTools', defaultLabel: 'Video Tools', to: '/tools?category=video' },
    ],
  },
  {
    titleKey: 'aiCol',
    defaultTitle: 'AI Features',
    links: [
      { key: 'askDocument', defaultLabel: 'Ask Document', to: '/tools/ai/ask-document' },
      { key: 'invoiceAi', defaultLabel: 'Invoice AI', to: '/tools/ai/invoice' },
      { key: 'resumeAi', defaultLabel: 'Resume AI', to: '/tools/ai/resume' },
      { key: 'translator', defaultLabel: 'Translator', to: '/tools/ai/translate' },
    ],
  },
  {
    titleKey: 'companyCol',
    defaultTitle: 'Company',
    links: [
      { key: 'home', defaultLabel: 'Home', to: '/' },
      { key: 'about', defaultLabel: 'About', to: '/about' },
      { key: 'careers', defaultLabel: 'Careers', to: '/careers' },
      { key: 'blog', defaultLabel: 'Blog', to: '/blog' },
      { key: 'pricing', defaultLabel: 'Pricing', to: '/pricing' },
      { key: 'contact', defaultLabel: 'Contact', to: '/contact' },
      { key: 'apiDocs', defaultLabel: 'API Docs', to: '/docs' },
      { key: 'knowledgeBase', defaultLabel: 'Help & Knowledge Base', to: '/help' },
    ],
  },
  {
    titleKey: 'legalCol',
    defaultTitle: 'Legal',
    links: [
      { key: 'privacyPolicy', defaultLabel: 'Privacy Policy', to: '/privacy' },
      { key: 'termsOfService', defaultLabel: 'Terms of Service', to: '/terms' },
      { key: 'cancellationPolicy', defaultLabel: 'Cancellation Policy', to: '/cancellation' },
      { key: 'refundPolicy', defaultLabel: 'Refund Policy', to: '/refund' },
      { key: 'cookiePolicy', defaultLabel: 'Cookie Policy', to: '/cookies' },
      { key: 'accessibility', defaultLabel: 'Accessibility', to: '/accessibility' },
    ],
  },
];

export const Footer: React.FC = () => {
  const { t } = useTranslation();
  const location = useLocation();

  // Do not render footer on dashboard or standalone auth pages
  if (
    location.pathname.startsWith('/dashboard') ||
    location.pathname === '/login' ||
    location.pathname === '/register'
  ) {
    return null;
  }

  const tagline = t(
    'footer.tagline',
    'Convert • Edit • Cut • Compress • Understand. The all-in-one AI document platform.'
  );
  const splitIdx = tagline.indexOf('. ');
  const primaryTagline = splitIdx !== -1 ? tagline.slice(0, splitIdx + 1) : tagline;
  const secondaryTagline = splitIdx !== -1 ? tagline.slice(splitIdx + 2) : '';

  return (
    <footer className="w-full bg-transparent text-slate-800 dark:text-slate-200 pt-5 sm:pt-6 pb-20 sm:pb-20 md:pb-5 px-4 sm:px-6 lg:px-8 relative z-20">
      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-2 md:grid-cols-6 gap-x-5 gap-y-4 sm:gap-x-6 sm:gap-y-5 lg:gap-8 mb-3">
          {/* Brand Info */}
          <div className="col-span-2">
            <Link to="/" className="inline-flex items-center gap-2 mb-2 group">
              <img
                src="/logo.png"
                alt="ConvertXAI Logo"
                width={36}
                height={36}
                loading="lazy"
                decoding="async"
                className="w-9 h-9 object-contain group-hover:scale-105 transition-transform drop-shadow-sm"
              />
              <span className="font-black text-xl tracking-tight text-slate-900 dark:text-white">
                ConvertX<span className="gradient-text">AI</span>
              </span>
            </Link>
            <p className="text-slate-600 dark:text-slate-400 text-xs sm:text-sm leading-snug max-w-md">
              {secondaryTagline ? (
                <>
                  {primaryTagline} <br />
                  {secondaryTagline}
                </>
              ) : (
                tagline
              )}
            </p>
          </div>

          {/* Navigation Columns: Tools, AI Features, Company, Legal */}
          {FOOTER_SECTIONS.map((col) => (
            <div key={col.titleKey} className="col-span-1">
              <h4 className="font-bold text-slate-900 dark:text-white mb-2 sm:mb-2.5 text-sm sm:text-base tracking-tight">
                {t(`footer.${col.titleKey}`, col.defaultTitle)}
              </h4>
              <ul className="space-y-1 sm:space-y-1.5">
                {col.links.map((item) => (
                  <li key={item.key}>
                    <Link
                      to={item.to}
                      className="text-slate-600 dark:text-slate-400 text-xs sm:text-sm hover:text-brand-600 dark:hover:text-brand-400 transition-colors duration-150 inline-block py-0.5 hover:translate-x-0.5 transform"
                    >
                      {t(`footer.${item.key}`, item.defaultLabel)}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Bottom Bar */}
        <div
          data-testid="footer-bottom-bar"
          className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-4 text-center text-slate-500 dark:text-slate-400 text-sm"
        >
          <p>© {new Date().getFullYear()} {t('footer.copyright', 'ConvertXAI. All rights reserved.')}</p>
          <div className="hidden sm:block text-slate-300 dark:text-slate-700">•</div>
          <div className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
            <span>{t('footer.madeWith', 'Made with')}</span>
            <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500 animate-pulse inline-block" />
            <span className="bg-gradient-to-r from-orange-600 via-slate-800 to-emerald-600 bg-clip-text text-transparent font-bold">
              {t('footer.inIndia', 'in India')}
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
