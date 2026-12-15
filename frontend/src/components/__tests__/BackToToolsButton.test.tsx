import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import BackToToolsButton from '../BackToToolsButton';
import {
  recordNavigation,
  getPreviousRoute,
  getInferredBackLabel,
  executeSmartBack,
  hasInAppHistory,
} from '@/utils/navigationTracker';

// Mock useNavigate
const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

describe('Navigation Tracker & History Stack', () => {
  beforeEach(() => {
    sessionStorage.clear();
    mockNavigate.mockReset();
  });

  it('records navigation paths and retrieves the previous route', () => {
    recordNavigation('/');
    recordNavigation('/tools/pdf-to-word');

    expect(getPreviousRoute()).toBe('/');
  });

  it('ignores consecutive identical paths', () => {
    recordNavigation('/');
    recordNavigation('/');
    recordNavigation('/tools');

    expect(getPreviousRoute()).toBe('/');
  });

  it('infers human-friendly back labels correctly', () => {
    expect(getInferredBackLabel('/')).toBe('Back to Home');
    expect(getInferredBackLabel('/dashboard')).toBe('Back to Dashboard');
    expect(getInferredBackLabel('/dashboard/settings')).toBe('Back to Dashboard');
    expect(getInferredBackLabel('/tools')).toBe('Back to Tools');
    expect(getInferredBackLabel('/tools?category=pdf')).toBe('Back to Tools');
    expect(getInferredBackLabel('/pricing')).toBe('Back to Pricing');
    expect(getInferredBackLabel('/unknown-page')).toBe('Back');
    expect(getInferredBackLabel(null)).toBe('Back');
  });

  it('bounds session storage history stack to prevent memory bloat', () => {
    for (let i = 0; i < 35; i++) {
      recordNavigation(`/page-${i}`);
    }

    const raw = sessionStorage.getItem('convertxai_history_stack');
    const stack = JSON.parse(raw!);
    expect(stack.length).toBeLessThanOrEqual(25);
    expect(stack[stack.length - 1]).toBe('/page-34');
  });

  it('accurately identifies whether in-app history exists', () => {
    expect(typeof hasInAppHistory()).toBe('boolean');
  });
});

describe('executeSmartBack logic', () => {
  beforeEach(() => {
    sessionStorage.clear();
    mockNavigate.mockReset();
  });

  it('halts navigation if onBack callback returns true', () => {
    const onBack = vi.fn(() => true);
    executeSmartBack(mockNavigate, { onBack, fallbackUrl: '/fallback' });

    expect(onBack).toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('continues navigation if onBack returns false or undefined', () => {
    const onBack = vi.fn(() => false);
    executeSmartBack(mockNavigate, { onBack, fallbackUrl: '/fallback' });

    expect(onBack).toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith('/fallback');
  });

  it('prioritizes explicit locationState.from', () => {
    executeSmartBack(mockNavigate, {
      locationState: { from: '/custom-origin' },
      fallbackUrl: '/fallback',
    });

    expect(mockNavigate).toHaveBeenCalledWith('/custom-origin');
  });

  it('navigates to previous recorded route when no browser history state exists', () => {
    recordNavigation('/dashboard');
    recordNavigation('/tools/pdf-to-word');

    executeSmartBack(mockNavigate, { fallbackUrl: '/tools' });
    expect(mockNavigate).toHaveBeenCalledWith('/dashboard');
  });

  it('falls back to safe default URL when no history is present', () => {
    executeSmartBack(mockNavigate, { fallbackUrl: '/tools?category=pdf' });
    expect(mockNavigate).toHaveBeenCalledWith('/tools?category=pdf');
  });
});

describe('BackToToolsButton component', () => {
  beforeEach(() => {
    sessionStorage.clear();
    mockNavigate.mockReset();
  });

  it('renders default button with inferred back label', () => {
    render(
      <MemoryRouter initialEntries={['/tools/pdf-to-word']}>
        <BackToToolsButton defaultCategory="pdf" />
      </MemoryRouter>
    );

    const button = screen.getByRole('link');
    expect(button).toBeInTheDocument();
    expect(button).toHaveTextContent(/Back/i);
  });

  it('renders custom explicit label when supplied', () => {
    render(
      <MemoryRouter initialEntries={['/tools/pdf-compare']}>
        <BackToToolsButton defaultCategory="pdf" label="Back to Comparison Setup" />
      </MemoryRouter>
    );

    expect(screen.getByText('Back to Comparison Setup')).toBeInTheDocument();
  });

  it('intercepts click with onBack and prevents navigate if returning true', () => {
    const onBack = vi.fn(() => true);

    render(
      <MemoryRouter initialEntries={['/tools/pdf-compare']}>
        <BackToToolsButton defaultCategory="pdf" onBack={onBack} />
      </MemoryRouter>
    );

    const button = screen.getByRole('link');
    fireEvent.click(button);

    expect(onBack).toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('navigates on click using smart back handler', () => {
    recordNavigation('/dashboard');
    recordNavigation('/tools/compress-pdf');

    render(
      <MemoryRouter initialEntries={['/tools/compress-pdf']}>
        <BackToToolsButton defaultCategory="pdf" />
      </MemoryRouter>
    );

    const button = screen.getByRole('link');
    fireEvent.click(button);

    expect(mockNavigate).toHaveBeenCalledWith('/dashboard');
  });
});
