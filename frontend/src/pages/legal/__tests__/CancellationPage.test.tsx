import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CancellationPage } from '../CancellationPage';

describe('CancellationPage', () => {
  it('renders the Cancel Anytime subscription policy and key legal links', () => {
    render(
      <MemoryRouter>
        <CancellationPage />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { level: 1, name: /cancellation policy/i })).toBeInTheDocument();
    expect(screen.getByText(/you can cancel your paid subscription at any time/i)).toBeInTheDocument();

    const subscriptionLinks = screen.getAllByRole('link', { name: /dashboard → subscription/i });
    expect(subscriptionLinks.length).toBeGreaterThanOrEqual(1);
    expect(subscriptionLinks[0]).toHaveAttribute('href', '/dashboard/subscription');

    const refundLink = screen.getByRole('link', { name: /refund policy/i });
    expect(refundLink).toHaveAttribute('href', '/refund');

    const pricingLink = screen.getByRole('link', { name: /pricing/i });
    expect(pricingLink).toHaveAttribute('href', '/pricing');
  });
});
