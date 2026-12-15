import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import KnowledgeBasePage from '../company/KnowledgeBasePage';

// Mock react-i18next
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, defaultVal?: string) => defaultVal || key,
    i18n: { language: 'en' },
  }),
}));

// Mock SeoHead
vi.mock('@/components/SeoHead', () => ({
  SeoHead: () => <div data-testid="mock-seo-head" />,
}));

describe('KnowledgeBasePage Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderComponent = () => {
    return render(
      <MemoryRouter>
        <KnowledgeBasePage />
      </MemoryRouter>
    );
  };

  it('renders the knowledge base hero and guides list directly without search or category filter bars', () => {
    renderComponent();

    expect(screen.getByText(/ConvertXAI Help Center & Knowledge Base/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/How can we help you today\?/i);

    // Verify search bar and category tabs are removed
    expect(screen.queryByPlaceholderText(/Search articles/i)).not.toBeInTheDocument();
    expect(screen.queryByText('All Topics')).not.toBeInTheDocument();

    // Verify articles are rendered directly
    expect(screen.getByText(/How to Merge Multiple PDF Documents/i)).toBeInTheDocument();
    expect(screen.getByText(/Ask Document: Chatting with Complex PDFs using AI/i)).toBeInTheDocument();
    expect(screen.getByText(/ConvertXAI Security Architecture & Zero Data Retention/i)).toBeInTheDocument();
    expect(screen.getByText(/Adding Legal eSignatures & Annotations to PDF Documents/i)).toBeInTheDocument();
  });

  it('opens article detail modal on click and displays instructions and feedback buttons', () => {
    renderComponent();

    const mergeArticle = screen.getByText(/How to Merge Multiple PDF Documents/i);
    fireEvent.click(mergeArticle);

    // Modal dialog should be visible
    const modal = screen.getByRole('dialog');
    expect(modal).toBeInTheDocument();
    expect(screen.getByText(/Step-by-Step Instructions/i)).toBeInTheDocument();
    expect(screen.getByText(/Open PDF Merger/i)).toBeInTheDocument();
    expect(screen.getByText(/Was this article helpful\?/i)).toBeInTheDocument();

    // Test feedback click - Yes
    const yesBtn = screen.getByLabelText('Mark article as helpful');
    fireEvent.click(yesBtn);
    expect(screen.getByText('Yes')).toBeInTheDocument();
    expect(screen.getByText(/Thanks for your feedback!/i)).toBeInTheDocument();

    // Test feedback click - No
    const noBtn = screen.getByLabelText('Mark article as not helpful');
    fireEvent.click(noBtn);
    expect(screen.getByText('No')).toBeInTheDocument();
    expect(screen.getByText(/Thanks, we'll improve it!/i)).toBeInTheDocument();

    // Close modal
    const closeBtn = screen.getByLabelText('Close article modal');
    fireEvent.click(closeBtn);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('renders direct support contact card at bottom of knowledge base', () => {
    renderComponent();

    expect(screen.getByText(/Need personalized assistance\?/i)).toBeInTheDocument();
    expect(screen.getByText(/Contact Engineering Support/i)).toBeInTheDocument();
  });
});
