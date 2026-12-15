import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PageLoading } from '../LoadingSpinner';

describe('PageLoading', () => {
  it('renders the ConvertXAI project logo and loading message', () => {
    render(<PageLoading message="Preparing workspace…" />);

    const logo = screen.getByAltText('ConvertXAI Logo');
    expect(logo).toBeInTheDocument();
    expect(logo).toHaveAttribute('src', '/logo.png');
    expect(screen.getByText('Preparing workspace…')).toBeInTheDocument();
  });
});
