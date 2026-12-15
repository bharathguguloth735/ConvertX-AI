import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import AllToolsPage from '../AllToolsPage';
import { RouteHistoryTracker } from '@/components/RouteHistoryTracker';
import { getPreviousNonToolsRoute, isToolsRoute } from '@/utils/navigationTracker';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: any) => {
      if (typeof options === 'string') return options;
      if (options?.defaultValue) return options.defaultValue;
      return key;
    },
    i18n: { language: 'en', changeLanguage: vi.fn() },
  }),
}));

vi.mock('framer-motion', () => {
  const stripMotionProps = (props: any) => {
    const {
      whileHover,
      whileTap,
      whileInView,
      initial,
      animate,
      exit,
      transition,
      viewport,
      variants,
      ...domProps
    } = props;
    return domProps;
  };
  return {
    motion: {
      div: (props: any) => <div {...stripMotionProps(props)} />,
    },
  };
});

function renderAtTools(initialEntries: any[] = ['/tools'], initialIndex = 0) {
  return render(
    <MemoryRouter initialEntries={initialEntries} initialIndex={initialIndex}>
      <RouteHistoryTracker />
      <Routes>
        <Route path="/" element={<div data-testid="home-route">Home Page</div>} />
        <Route path="/dashboard" element={<div data-testid="dashboard-route">Dashboard Page</div>} />
        <Route path="/pricing" element={<div data-testid="pricing-route">Pricing Page</div>} />
        <Route path="/tools" element={<AllToolsPage />} />
        <Route path="/tools/pdf/merge" element={<div data-testid="merge-route">Merge Tool</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('AllToolsPage back navigation', () => {
  beforeEach(() => {
    sessionStorage.clear();
    window.history.replaceState({}, '');
    window.scrollTo = vi.fn();
  });

  it('recognizes /tools subtree routes and locates previous non-tools origin', () => {
    expect(isToolsRoute('/tools')).toBe(true);
    expect(isToolsRoute('/tools?category=pdf')).toBe(true);
    expect(isToolsRoute('/tools/pdf/merge')).toBe(true);
    expect(isToolsRoute('/')).toBe(false);
    expect(isToolsRoute('/dashboard')).toBe(false);

    sessionStorage.setItem(
      'convertxai_history_stack',
      JSON.stringify(['/pricing', '/tools', '/tools/pdf/merge', '/tools'])
    );
    expect(getPreviousNonToolsRoute()).toBe('/pricing');
  });

  it('renders Back to Home with href="/" on direct visit and navigates to / without self-looping', () => {
    sessionStorage.setItem('convertxai_last_tools_view', JSON.stringify({ category: 'pdf', query: '' }));
    renderAtTools(['/tools']);

    const backLink = screen.getByRole('link', { name: /back to home/i });
    expect(backLink).toBeInTheDocument();
    expect(backLink).toHaveAttribute('href', '/');

    fireEvent.click(backLink);
    expect(screen.getByTestId('home-route')).toBeInTheDocument();
  });

  it('infers origin route from session history stack when arriving from dashboard', () => {
    sessionStorage.setItem('convertxai_history_stack', JSON.stringify(['/dashboard', '/tools']));
    renderAtTools(['/tools']);

    const backLink = screen.getByRole('link', { name: /back to dashboard/i });
    expect(backLink).toHaveAttribute('href', '/dashboard');

    fireEvent.click(backLink);
    expect(screen.getByTestId('dashboard-route')).toBeInTheDocument();
  });

  it('ignores intermediate /tools sub-routes so returning from a tool never bounces back into the tool', () => {
    sessionStorage.setItem(
      'convertxai_history_stack',
      JSON.stringify(['/pricing', '/tools', '/tools/pdf/merge', '/tools'])
    );
    renderAtTools([{ pathname: '/tools', state: { from: '/tools/pdf/merge' } }]);

    const backLink = screen.getByRole('link', { name: /back to pricing/i });
    expect(backLink).toHaveAttribute('href', '/pricing');

    fireEvent.click(backLink);
    expect(screen.getByTestId('pricing-route')).toBeInTheDocument();
  });

  it('leaves /tools to origin in a single click even after switching category tabs', () => {
    sessionStorage.setItem('convertxai_history_stack', JSON.stringify(['/', '/tools']));
    renderAtTools(['/', '/tools'], 1);

    const pdfCategoryBtn = screen.getByRole('button', { name: /\bPDF\b/i });
    fireEvent.click(pdfCategoryBtn);

    const backLink = screen.getByRole('link', { name: /back to home/i });
    expect(backLink).toHaveAttribute('href', '/');

    fireEvent.click(backLink);
    expect(screen.getByTestId('home-route')).toBeInTheDocument();
  });
});
