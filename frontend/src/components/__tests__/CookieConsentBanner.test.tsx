import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { CookieConsentBanner } from '../CookieConsentBanner';

const STORAGE_KEY = 'convertxai_cookie_consent';

describe('CookieConsentBanner Component', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('appears after timeout when no consent is stored', () => {
    render(
      <BrowserRouter>
        <CookieConsentBanner />
      </BrowserRouter>
    );

    // Initially not visible (timeout is 500ms)
    expect(screen.queryByRole('dialog', { name: /Cookie consent/i })).not.toBeInTheDocument();

    // Fast-forward timers
    act(() => {
      vi.advanceTimersByTime(600);
    });

    expect(screen.getByRole('dialog', { name: /Cookie consent/i })).toBeInTheDocument();
    expect(screen.getByText('We use cookies')).toBeInTheDocument();
    expect(screen.queryByText('🍪')).not.toBeInTheDocument();
  });

  it('does not appear when consent is already recorded in localStorage', () => {
    localStorage.setItem(STORAGE_KEY, 'all');

    render(
      <BrowserRouter>
        <CookieConsentBanner />
      </BrowserRouter>
    );

    act(() => {
      vi.advanceTimersByTime(600);
    });

    expect(screen.queryByRole('dialog', { name: /Cookie consent/i })).not.toBeInTheDocument();
  });

  it('records "all" when Accept All is clicked', () => {
    render(
      <BrowserRouter>
        <CookieConsentBanner />
      </BrowserRouter>
    );

    act(() => {
      vi.advanceTimersByTime(600);
    });

    const acceptBtn = screen.getByRole('button', { name: /Accept All/i });
    fireEvent.click(acceptBtn);

    expect(localStorage.getItem(STORAGE_KEY)).toBe('all');
  });

  it('records "essential" when Essential Only is clicked', () => {
    render(
      <BrowserRouter>
        <CookieConsentBanner />
      </BrowserRouter>
    );

    act(() => {
      vi.advanceTimersByTime(600);
    });

    const essentialBtn = screen.getByRole('button', { name: /^Essential Only$/i });
    fireEvent.click(essentialBtn);

    expect(localStorage.getItem(STORAGE_KEY)).toBe('essential');
  });

  it('toggles customize panel with cookie details', () => {
    render(
      <BrowserRouter>
        <CookieConsentBanner />
      </BrowserRouter>
    );

    act(() => {
      vi.advanceTimersByTime(600);
    });

    const customizeBtn = screen.getByRole('button', { name: /Customize/i });
    fireEvent.click(customizeBtn);

    expect(screen.getByText('Essential Cookies')).toBeInTheDocument();
    expect(screen.getByText(/Always On/i)).toBeInTheDocument();

    const dialog = screen.getByRole('dialog', { name: /Cookie consent/i });
    expect(dialog.className).toContain('bottom-20');
    expect(dialog.className).toContain('md:bottom-5');
  });
});
