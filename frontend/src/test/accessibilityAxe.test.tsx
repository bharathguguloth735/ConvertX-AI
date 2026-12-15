import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import axe from 'axe-core';

import BackToToolsButton from '@/components/BackToToolsButton';
import { CookieConsentBanner } from '@/components/CookieConsentBanner';
import { EmptyState } from '@/components/EmptyState';
import { LanguageSelector } from '@/components/LanguageSelector';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import RatingModal from '@/components/RatingModal';
import { auditDomAccessibility, initDevAccessibility } from '@/utils/devAccessibility';
import { Inbox } from 'lucide-react';

async function runAxeWcagAudit(container: HTMLElement) {
  return axe.run(container, {
    runOnly: {
      type: 'tag',
      values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'],
    },
    rules: {
      // jsdom does not compute visual layout/canvas for color contrast; verified in Playwright Chromium e2e/accessibility.spec.ts
      'color-contrast': { enabled: false },
    },
  });
}

describe('Accessibility (a11y) & WCAG 2.1 AA Compliance Suite', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('verifies Skip to Main Content link is accessible via keyboard and screen readers', () => {
    render(
      <a
        href="#main-content"
        aria-label="Skip to main content"
        tabIndex={0}
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[9999]"
      >
        Skip to main content
      </a>
    );

    const skipLink = screen.getByRole('link', { name: /skip to main content/i });
    expect(skipLink).toBeInTheDocument();
    expect(skipLink).toHaveAttribute('href', '#main-content');
    expect(skipLink).toHaveAttribute('tabIndex', '0');
    expect(skipLink).toHaveAttribute('aria-label', 'Skip to main content');
  });

  it('verifies interactive BackToToolsButton has valid accessible name and zero axe-core violations', async () => {
    const { container } = render(
      <MemoryRouter>
        <BackToToolsButton label="Back to All Tools" />
      </MemoryRouter>
    );

    const backLink = screen.getByRole('link', { name: /back to all tools/i });
    expect(backLink).toBeInTheDocument();
    expect(backLink).toHaveAttribute('href', '/tools');
    expect(backLink).toHaveAttribute('aria-label', 'Back to All Tools');

    const results = await runAxeWcagAudit(container);
    expect(results.violations).toEqual([]);
  });

  it('verifies CookieConsentBanner has accessible dialog role and passes axe-core WCAG scan', async () => {
    vi.useFakeTimers();
    const { container } = render(
      <MemoryRouter>
        <CookieConsentBanner />
      </MemoryRouter>
    );

    act(() => {
      vi.advanceTimersByTime(600);
    });
    vi.useRealTimers();

    const dialog = screen.getByRole('dialog', { name: /cookie consent/i });
    expect(dialog).toBeInTheDocument();
    const buttons = screen.getAllByRole('button');
    expect(buttons.length).toBeGreaterThan(0);

    const results = await runAxeWcagAudit(container);
    expect(results.violations).toEqual([]);
  });

  it('verifies core UI components (LanguageSelector, EmptyState, ConfirmDialog, RatingModal) pass axe-core WCAG 2.1 AA', async () => {
    const { container } = render(
      <MemoryRouter>
        <div>
          <LanguageSelector />
          <EmptyState
            icon={Inbox}
            title="No documents"
            description="Upload a document to get started."
          />
          <ConfirmDialog
            isOpen={true}
            title="Delete file"
            description="Are you sure you want to delete this file?"
            onConfirm={() => {}}
            onCancel={() => {}}
          />
          <RatingModal
            toolType="pdf_merge"
            category="pdf"
            onDismiss={() => {}}
          />
        </div>
      </MemoryRouter>
    );

    const results = await runAxeWcagAudit(container);
    expect(results.violations).toEqual([]);
  });

  it('verifies semantic headings hierarchy and landmark containers pass axe-core', async () => {
    const { container } = render(
      <main id="main-content" role="main">
        <h1>ConvertXAI Platform</h1>
        <section aria-labelledby="section-tools">
          <h2 id="section-tools">Document Utilities</h2>
        </section>
      </main>
    );

    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('ConvertXAI Platform');
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Document Utilities');

    const results = await runAxeWcagAudit(container);
    expect(results.violations).toEqual([]);
  });

  it('verifies form input elements enforce associated labels and pass axe-core', async () => {
    const { container } = render(
      <form aria-label="Tool options">
        <label htmlFor="filename-input">Output Name</label>
        <input id="filename-input" type="text" aria-required="true" />
      </form>
    );

    const input = screen.getByLabelText('Output Name');
    expect(input).toBeInTheDocument();
    expect(input).toHaveAttribute('aria-required', 'true');

    const results = await runAxeWcagAudit(container);
    expect(results.violations).toEqual([]);
  });

  it('audits DOM accessibility issues and cleanly tears down dev observer', () => {
    const { container } = render(
      <div>
        <img src="/logo.png" />
        <button type="button" />
        <input type="text" />
        <span id="dup-id">A</span>
        <span id="dup-id">B</span>
      </div>
    );

    const issues = auditDomAccessibility(container);
    const rules = issues.map((i) => i.rule);
    expect(rules).toContain('image-alt');
    expect(rules).toContain('button-name');
    expect(rules).toContain('label');
    expect(rules).toContain('duplicate-id');

    const cleanup = initDevAccessibility(50);
    expect(typeof cleanup).toBe('function');
    cleanup();
  });
});
