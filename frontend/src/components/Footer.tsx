import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Zap } from 'lucide-react';
import { useLiveViewers } from '@/hooks/useLiveViewers';

interface FooterLink {
  label: string;
  to: string;
}

interface FooterSection {
  id: string;
  title: string;
  links: FooterLink[];
}

const FOOTER_SECTIONS: FooterSection[] = [
  {
    id: 'about',
    title: 'About DocuFlowAI',
    links: [
      { label: 'About Us', to: '/about' },
      { label: 'Our Mission', to: '/about#mission' },
      { label: 'Security & Privacy', to: '/privacy' },
      { label: 'Contact Us', to: '/contact' },
    ],
  },
  {
    id: 'help',
    title: 'Help Center',
    links: [
      { label: 'Help & Support', to: '/help-support' },
      { label: 'FAQs', to: '/faqs' },
      { label: 'Getting Started', to: '/getting-started' },
      { label: 'Troubleshooting', to: '/troubleshooting' },
    ],
  },
  {
    id: 'resources',
    title: 'Resources',
    links: [
      { label: 'Documentation', to: '/docs' },
      { label: 'Blog', to: '/blog' },
      { label: 'Tutorials', to: '/tutorials' },
      { label: 'API Documentation', to: '/docs/api' },
    ],
  },
  {
    id: 'partners',
    title: 'Partner Programs',
    links: [
      { label: 'Affiliate Program', to: '/affiliate' },
      { label: 'Developer Program', to: '/developers' },
      { label: 'Business Partnership', to: '/partners' },
    ],
  },
  {
    id: 'account',
    title: 'Account',
    links: [
      { label: 'My Files', to: '/dashboard/files' },
      { label: 'Account Settings', to: '/dashboard/settings' },
      { label: 'Notifications', to: '/dashboard/settings#notifications' },
      { label: 'Favorites', to: '/dashboard/favorites' },
      { label: 'History', to: '/dashboard/history' },
    ],
  },
  {
    id: 'subscription',
    title: 'Subscription',
    links: [
      { label: 'Plans', to: '/pricing' },
      { label: 'Billing', to: '/billing' },
      { label: 'Invoices', to: '/billing/invoices' },
      { label: 'Manage Subscription', to: '/subscription' },
    ],
  },
];

export const Footer: React.FC = () => {
  const location = useLocation();
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({});
  const { totalViews } = useLiveViewers();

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

  const toggleSection = (id: string) => {
    setOpenSections((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const visitorValue = Math.max(1, totalViews || 4795225).toLocaleString();

  return (
    <footer className="w-full bg-white text-slate-900">
      <div className="mx-auto w-full max-w-[1200px] px-5 sm:px-8 lg:px-12">
        <div className="pt-6 pb-3">
          <div className="flex items-center gap-3 mb-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-gradient-to-br from-indigo-500 via-blue-500 to-violet-500 shadow-md">
              <Zap className="h-6 w-6 text-white" fill="white" />
            </div>
            <h3 className="text-[2rem] sm:text-[2.2rem] font-black tracking-[-0.04em] text-slate-900 leading-none">
              DocuFlow AI
            </h3>
          </div>

          <p className="text-[1.08rem] sm:text-[1.3rem] font-medium leading-snug text-slate-900 tracking-[-0.02em]">
            Convert • Edit • Cut • Compress • Understand.<br />
            The all-in-one AI document platform.
          </p>

          <div className="mt-6 rounded-[18px] bg-[#1f61ff] px-4 py-3 sm:px-5 sm:py-4 shadow-md">
            <div className="flex items-center gap-3 text-white">
              <span className="text-[1.3rem] sm:text-[1.6rem] font-medium tracking-[-0.02em]">Visitor:</span>
              <span className="rounded-md bg-black/80 px-3 py-1 font-mono text-[1.15rem] sm:text-[1.4rem] font-bold tracking-tight text-white shadow-inner">
                {visitorValue}
              </span>
            </div>
          </div>

          {FOOTER_SECTIONS.map((section) => {
            const isOpen = !!openSections[section.id];
            const panelId = `footer-panel-${section.id}`;

            return (
              <div key={section.id} className="w-full border-b border-slate-200 last:border-b-0 mt-2">
                <div className="flex items-center justify-between min-h-[58px] sm:min-h-[64px]">
                  <button
                    type="button"
                    className="flex-1 text-left py-3 pr-3 text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white rounded-md"
                    onClick={() => toggleSection(section.id)}
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                  >
                    <span className="block text-[1.2rem] sm:text-[1.35rem] md:text-[1.5rem] font-medium leading-none tracking-[-0.02em]">
                      {section.title}
                    </span>
                  </button>

                  <button
                    type="button"
                    className="flex h-10 w-10 items-center justify-center rounded-md text-slate-700 transition-colors hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                    onClick={() => toggleSection(section.id)}
                    aria-label={isOpen ? `Collapse ${section.title}` : `Expand ${section.title}`}
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                  >
                    <span className="block text-3xl leading-none select-none font-light">
                      {isOpen ? '−' : '+'}
                    </span>
                  </button>
                </div>

                <div
                  id={panelId}
                  className={`overflow-hidden transition-all duration-300 ease-in-out ${
                    isOpen ? 'max-h-[500px] opacity-100' : 'max-h-0 opacity-0'
                  }`}
                  aria-hidden={!isOpen}
                >
                  <ul className="pb-5 pt-1 space-y-3">
                    {section.links.map((item) => (
                      <li key={item.label}>
                        <Link
                          to={item.to}
                          className="block text-base sm:text-lg text-slate-600 hover:text-slate-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 rounded-md px-1 py-1"
                        >
                          {item.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </footer>
  );
};

export default Footer;
