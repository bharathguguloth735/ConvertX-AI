import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { Footer } from '../Footer';

// Mock react-i18next
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) => typeof fallback === 'string' ? fallback : key,
  }),
}));

describe('Footer Component', () => {
  beforeEach(() => {
    render(
      <BrowserRouter>
        <Footer />
      </BrowserRouter>
    );
  });

  it('renders ConvertXAI brand name', () => {
    expect(screen.getByAltText('ConvertXAI Logo')).toBeInTheDocument();
    const brandElement = screen.getByText((_content, element) => {
      return (
        element?.tagName.toLowerCase() === 'span' &&
        element?.textContent === 'ConvertXAI'
      );
    });
    expect(brandElement).toBeInTheDocument();
  });

  it('renders all 4 footer column headings (Tools, AI Features, Company, Legal)', () => {
    expect(screen.getByRole('heading', { level: 4, name: 'Tools' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 4, name: 'AI Features' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 4, name: 'Company' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 4, name: 'Legal' })).toBeInTheDocument();
  });

  it('renders tool links (PDF Tools, Image Tools, Audio Tools, Video Tools)', () => {
    const toolLinks = [
      { name: 'PDF Tools', href: '/tools?category=pdf' },
      { name: 'Image Tools', href: '/tools?category=image' },
      { name: 'Audio Tools', href: '/tools?category=audio' },
      { name: 'Video Tools', href: '/tools?category=video' },
    ];

    toolLinks.forEach(({ name, href }) => {
      const link = screen.getByRole('link', { name });
      expect(link).toBeInTheDocument();
      expect(link).toHaveAttribute('href', href);
    });
  });

  it('renders AI feature links (Ask Document, Invoice Ai, Resume AI, Translator) without Summarizer', () => {
    const aiLinks = [
      { name: /ask document/i, href: '/tools/ai/ask-document' },
      { name: /invoice ai/i, href: '/tools/ai/invoice' },
      { name: /resume ai/i, href: '/tools/ai/resume' },
      { name: /translator/i, href: '/tools/ai/translate' },
    ];

    aiLinks.forEach(({ name, href }) => {
      const link = screen.getByRole('link', { name });
      expect(link).toBeInTheDocument();
      expect(link).toHaveAttribute('href', href);
    });

    expect(screen.queryByRole('link', { name: /summarizer/i })).not.toBeInTheDocument();
  });

  it('renders company links (Home, About, Blog, Pricing, Contact)', () => {
    const companyLinks = [
      { name: 'Home', href: '/' },
      { name: 'About', href: '/about' },
      { name: 'Blog', href: '/blog' },
      { name: 'Pricing', href: '/pricing' },
      { name: 'Contact', href: '/contact' },
    ];

    companyLinks.forEach(({ name, href }) => {
      const link = screen.getByRole('link', { name });
      expect(link).toBeInTheDocument();
      expect(link).toHaveAttribute('href', href);
    });
  });

  it('renders legal links (Privacy Policy, Terms of Service, Cancellation Policy, Refund Policy, Cookie Policy, Accessibility)', () => {
    const legalLinks = [
      { name: 'Privacy Policy', href: '/privacy' },
      { name: 'Terms of Service', href: '/terms' },
      { name: 'Cancellation Policy', href: '/cancellation' },
      { name: 'Refund Policy', href: '/refund' },
      { name: 'Cookie Policy', href: '/cookies' },
      { name: 'Accessibility', href: '/accessibility' },
    ];

    legalLinks.forEach(({ name, href }) => {
      const link = screen.getByRole('link', { name });
      expect(link).toBeInTheDocument();
      expect(link).toHaveAttribute('href', href);
    });
  });

  it('all links have valid href attributes', () => {
    const allLinks = screen.getAllByRole('link');
    expect(allLinks.length).toBeGreaterThan(0);

    allLinks.forEach((link) => {
      const href = link.getAttribute('href');
      expect(href).toBeTruthy();
      expect(typeof href).toBe('string');
      expect(href?.startsWith('/')).toBe(true);
    });
  });

  it('renders copyright text with current year', () => {
    const currentYear = new Date().getFullYear();
    const copyrightElement = screen.getByText(
      new RegExp(`©\\s*${currentYear}\\s*ConvertXAI\\.\\s*All rights reserved\\.`)
    );
    expect(copyrightElement).toBeInTheDocument();
  });

  it('renders tagline text', () => {
    const tagline = screen.getByText(
      'Convert • Edit • Cut • Compress • Understand. The all-in-one AI document platform.'
    );
    expect(tagline).toBeInTheDocument();
    expect(tagline.querySelector('br')).not.toBeNull();
  });

  it('centers the bottom bar and omits divider line and Cookie Settings button', () => {
    expect(screen.queryByRole('button', { name: /cookie settings/i })).toBeNull();
    expect(screen.queryByText(/Cookie Settings/i)).toBeNull();
    expect(document.querySelector('footer .border-t')).toBeNull();
    const bottomBar = screen.getByTestId('footer-bottom-bar');
    expect(bottomBar.className).toContain('justify-center');
    expect(bottomBar.className).toContain('text-center');

    const grid = document.querySelector('footer .grid');
    expect(grid?.className).toContain('gap-y-4');
    expect(grid?.className.split(/\s+/)).not.toContain('gap-8');
    const firstList = document.querySelector('footer ul');
    expect(firstList?.className).toContain('space-y-1');

    const footerEl = document.querySelector('footer');
    expect(footerEl?.className).toContain('bg-transparent');
    expect(footerEl?.className).not.toContain('bg-white/75');
  });
});
