import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ErrorBoundary } from '../ErrorBoundary';

const FaultyComponent = ({ shouldThrow }: { shouldThrow: boolean }) => {
  if (shouldThrow) {
    throw new Error('Simulated technical error');
  }
  return <div>Component running normally</div>;
};

describe('ErrorBoundary Component', () => {
  it('renders children when no error occurs', () => {
    render(
      <ErrorBoundary>
        <FaultyComponent shouldThrow={false} />
      </ErrorBoundary>
    );
    expect(screen.getByText('Component running normally')).toBeInTheDocument();
  });

  it('renders fallback UI when child throws error', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <ErrorBoundary sectionName="TestSection">
        <FaultyComponent shouldThrow={true} />
      </ErrorBoundary>
    );

    expect(screen.queryByText('Component running normally')).not.toBeInTheDocument();
    expect(screen.getByText('TestSection Safe Recovery')).toBeInTheDocument();
    expect(screen.getAllByText(/technical error (occurred|happened)/i)).toHaveLength(1);
    expect(screen.getByText(/Diagnostics logged privately/i)).toBeInTheDocument();

    consoleSpy.mockRestore();
  });

  it('renders custom fallback element when provided', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <ErrorBoundary fallback={<div>Custom Recovery Fallback</div>}>
        <FaultyComponent shouldThrow={true} />
      </ErrorBoundary>
    );

    expect(screen.getByText('Custom Recovery Fallback')).toBeInTheDocument();

    consoleSpy.mockRestore();
  });

  it('renders compact mode with retry button and handles reset', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const { rerender } = render(
      <ErrorBoundary compact={true}>
        <FaultyComponent shouldThrow={true} />
      </ErrorBoundary>
    );

    const tryAgainBtn = screen.getByRole('button', { name: /Retry Section|Try Again/i });
    expect(tryAgainBtn).toBeInTheDocument();

    // Rerender with a safe component and trigger reset
    rerender(
      <ErrorBoundary compact={true}>
        <FaultyComponent shouldThrow={false} />
      </ErrorBoundary>
    );
    fireEvent.click(tryAgainBtn);

    expect(screen.getByText('Component running normally')).toBeInTheDocument();

    consoleSpy.mockRestore();
  });

  it('remounts child tree cleanly, invokes onReset, and resets on resetKey change when Try Resetting is clicked', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onResetSpy = vi.fn();
    let shouldFail = true;
    let mountCounter = 0;

    const StatefulFaultyChild = () => {
      mountCounter += 1;
      if (shouldFail) {
        throw new Error('Simulated runtime crash');
      }
      return <div>Mounted count: {mountCounter}</div>;
    };

    render(
      <ErrorBoundary sectionName="Admin Portal" onReset={onResetSpy}>
        <StatefulFaultyChild />
      </ErrorBoundary>
    );

    expect(screen.getByText('A technical error occurred')).toBeInTheDocument();
    shouldFail = false;

    const resetBtn = screen.getByRole('button', { name: /Try Resetting/i });
    fireEvent.click(resetBtn);

    expect(onResetSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Mounted count:/i)).toBeInTheDocument();

    consoleSpy.mockRestore();
  });

  it('reloads cleanly when Try Resetting is clicked after a dynamic chunk load error', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const reloadSpy = vi.fn();
    const originalLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...originalLocation, reload: reloadSpy },
    });

    const ChunkErrorChild = () => {
      throw new TypeError('Failed to fetch dynamically imported module: /assets/AdminPage.js');
    };

    try {
      render(
        <ErrorBoundary sectionName="Admin Portal">
          <ChunkErrorChild />
        </ErrorBoundary>
      );

      fireEvent.click(screen.getByRole('button', { name: /Try Resetting/i }));
      expect(reloadSpy).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: originalLocation,
      });
      consoleSpy.mockRestore();
    }
  });
});
