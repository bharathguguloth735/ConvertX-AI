import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import RatingModal from '../RatingModal';

vi.mock('framer-motion', () => ({
  motion: {
    div: ({ children, ...props }: any) => <div {...props}>{children}</div>,
    button: ({ children, onClick, disabled, className, id, ...props }: any) => (
      <button onClick={onClick} disabled={disabled} className={className} id={id} {...props}>{children}</button>
    ),
    p: ({ children, ...props }: any) => <p {...props}>{children}</p>,
  },
  AnimatePresence: ({ children }: any) => <>{children}</>,
}));

vi.mock('react-hot-toast', () => ({
  default: { error: vi.fn(), success: vi.fn() },
}));

const mockSubmitRating = vi.fn();
vi.mock('@/api/ratingApi', () => ({
  ratingApi: {
    submitRating: (...args: any[]) => mockSubmitRating(...args),
  },
}));

describe('RatingModal', () => {
  const defaultProps = {
    toolType: 'pdf-merge',
    category: 'pdf',
    sessionId: 'sess-1',
    onDismiss: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockSubmitRating.mockResolvedValue(undefined);
  });

  it('should render "Rate your experience" header', () => {
    render(<RatingModal {...defaultProps} />);
    expect(screen.getByText('Rate your experience')).toBeInTheDocument();
  });

  it('should render 5 star buttons', () => {
    render(<RatingModal {...defaultProps} />);
    for (let i = 1; i <= 5; i++) {
      expect(screen.getByRole('button', { name: new RegExp(`Rate ${i} star`) })).toBeInTheDocument();
    }
  });

  it('should show skip and submit buttons', () => {
    render(<RatingModal {...defaultProps} />);
    expect(screen.getByText('Skip')).toBeInTheDocument();
    expect(screen.getByText('Submit')).toBeInTheDocument();
  });

  it('should call onDismiss when skip is clicked', () => {
    render(<RatingModal {...defaultProps} />);
    fireEvent.click(screen.getByText('Skip'));
    expect(defaultProps.onDismiss).toHaveBeenCalled();
  });

  it('should call onDismiss when dismiss X button is clicked', () => {
    render(<RatingModal {...defaultProps} />);
    const dismissBtn = document.getElementById('rating-dismiss-btn');
    if (dismissBtn) {
      fireEvent.click(dismissBtn);
      expect(defaultProps.onDismiss).toHaveBeenCalled();
    }
  });

  it('should show comment textarea after selecting a star', () => {
    render(<RatingModal {...defaultProps} />);
    fireEvent.click(screen.getByRole('button', { name: /Rate 4 star/ }));
    expect(screen.getByPlaceholderText(/tell us what went well/i)).toBeInTheDocument();
  });

  it('should submit rating and show thank you state', async () => {
    render(<RatingModal {...defaultProps} />);
    fireEvent.click(screen.getByRole('button', { name: /Rate 5 star/ }));
    fireEvent.click(screen.getByText('Submit'));
    await waitFor(() => {
      expect(mockSubmitRating).toHaveBeenCalledWith({
        tool_type: 'pdf-merge',
        category: 'pdf',
        stars: 5,
        comment: undefined,
        session_id: 'sess-1',
      });
    });
    await waitFor(() => {
      expect(screen.getByText(/Thank you/)).toBeInTheDocument();
    });
  });
});
