import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { formatSize, StatusBadge, FileTypeIcon } from '../DashboardCommon';

describe('DashboardCommon utilities and components', () => {
  describe('formatSize', () => {
    it('formats bytes correctly', () => {
      expect(formatSize(500)).toBe('500 B');
    });

    it('formats kilobytes correctly', () => {
      expect(formatSize(2048)).toBe('2.0 KB');
      expect(formatSize(1536)).toBe('1.5 KB');
    });

    it('formats megabytes correctly', () => {
      expect(formatSize(5 * 1024 * 1024)).toBe('5.0 MB');
      expect(formatSize(10.5 * 1024 * 1024)).toBe('10.5 MB');
    });
  });

  describe('StatusBadge', () => {
    it('renders completed badge with correct css class', () => {
      render(<StatusBadge status="completed" />);
      const badge = screen.getByText('completed');
      expect(badge).toBeInTheDocument();
      expect(badge).toHaveClass('badge-success');
    });

    it('renders failed badge with error class', () => {
      render(<StatusBadge status="failed" />);
      const badge = screen.getByText('failed');
      expect(badge).toBeInTheDocument();
      expect(badge).toHaveClass('badge-error');
    });

    it('renders processing badge with warn class', () => {
      render(<StatusBadge status="processing" />);
      const badge = screen.getByText('processing');
      expect(badge).toBeInTheDocument();
      expect(badge).toHaveClass('badge-warn');
    });

    it('falls back to badge-pending on unknown status', () => {
      render(<StatusBadge status="unknown_status" />);
      const badge = screen.getByText('unknown_status');
      expect(badge).toBeInTheDocument();
      expect(badge).toHaveClass('badge-pending');
    });
  });

  describe('FileTypeIcon', () => {
    it('renders PDF file icon container', () => {
      const { container } = render(<FileTypeIcon mime="application/pdf" />);
      expect(container.firstChild).toHaveClass('bg-red-500/20');
    });

    it('renders Image file icon container', () => {
      const { container } = render(<FileTypeIcon mime="image/png" />);
      expect(container.firstChild).toHaveClass('bg-violet-500/20');
    });

    it('renders Audio file icon container', () => {
      const { container } = render(<FileTypeIcon mime="audio/mpeg" />);
      expect(container.firstChild).toHaveClass('bg-emerald-500/20');
    });

    it('renders Video file icon container', () => {
      const { container } = render(<FileTypeIcon mime="video/mp4" />);
      expect(container.firstChild).toHaveClass('bg-blue-500/20');
    });
  });
});
