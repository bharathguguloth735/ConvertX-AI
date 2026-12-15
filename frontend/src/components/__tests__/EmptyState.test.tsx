import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { EmptyState, EmptyFiles, EmptyFavorites } from '../EmptyState';

describe('EmptyState Component', () => {
  it('renders title and description properly', () => {
    render(
      <EmptyState
        title="No items found"
        description="Try adjusting your filter or search query."
      />
    );
    expect(screen.getByText('No items found')).toBeInTheDocument();
    expect(screen.getByText('Try adjusting your filter or search query.')).toBeInTheDocument();
  });

  it('handles action button click events', () => {
    const handleClick = vi.fn();
    render(
      <EmptyState
        title="Queue is empty"
        action={{
          label: 'Add Files',
          onClick: handleClick,
        }}
      />
    );

    const button = screen.getByRole('button', { name: /Add Files/i });
    expect(button).toBeInTheDocument();
    fireEvent.click(button);
    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  it('renders pre-built EmptyFiles component with action link', () => {
    render(
      <BrowserRouter>
        <EmptyFiles />
      </BrowserRouter>
    );
    expect(screen.getByText('No files yet')).toBeInTheDocument();
  });

  it('renders pre-built EmptyFavorites component with browse tools link', () => {
    render(
      <BrowserRouter>
        <EmptyFavorites />
      </BrowserRouter>
    );
    expect(screen.getByText('No favourites yet')).toBeInTheDocument();
  });
});
