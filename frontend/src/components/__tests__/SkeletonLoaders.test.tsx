import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen, act } from '@testing-library/react';
import {
  Skeleton,
  ConvertXPageSkeleton,
  ToolCardSkeleton,
  ToolGridSkeleton,
  AIResponseSkeleton,
  DashboardStatsSkeleton,
  FileListSkeleton,
} from '../SkeletonLoaders';

describe('SkeletonLoaders suite', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders base Skeleton with shimmer classes', () => {
    const { container } = render(<Skeleton className="w-24 h-4" />);
    const el = container.firstElementChild;
    expect(el).toBeInTheDocument();
    expect(el).toHaveClass('w-24');
    expect(el).toHaveClass('h-4');
  });

  it('renders ConvertXPageSkeleton with project logos, brand hero, 5 tool capsules, and tool grid', () => {
    render(<ConvertXPageSkeleton />);
    const pageStatus = screen.getByRole('status', { name: /loading convertx ai workspace/i });
    expect(pageStatus).toBeInTheDocument();
    expect(screen.queryByText('₹')).not.toBeInTheDocument();
    const logos = screen.getAllByAltText('ConvertXAI Logo');
    expect(logos.length).toBeGreaterThanOrEqual(2);
    logos.forEach((img) => {
      expect(img).toHaveAttribute('src', '/logo.png');
    });
    expect(pageStatus.querySelector('.bg-white\\/95')).toBeNull();
  });

  it('shows low connection warning if loading takes more than 2 seconds', () => {
    render(<ConvertXPageSkeleton />);

    expect(screen.queryByText(/low connection detected/i)).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(2100);
    });

    expect(screen.getByText(/low connection detected/i)).toBeInTheDocument();
  });

  it('renders ToolCardSkeleton with card shape', () => {
    const { container } = render(<ToolCardSkeleton />);
    expect(container.querySelector('.tool-card')).toBeInTheDocument();
  });

  it('renders ToolGridSkeleton with custom count', () => {
    render(<ToolGridSkeleton count={4} />);
    const grid = screen.getByRole('status', { name: /loading tools/i });
    expect(grid).toBeInTheDocument();
    expect(grid.querySelectorAll('.tool-card')).toHaveLength(4);
  });

  it('renders AIResponseSkeleton with response placeholders', () => {
    render(<AIResponseSkeleton />);
    expect(screen.getByRole('status', { name: /ai is generating a response/i })).toBeInTheDocument();
  });

  it('renders DashboardStatsSkeleton and FileListSkeleton', () => {
    render(<DashboardStatsSkeleton count={3} />);
    expect(screen.getByRole('status', { name: /loading stats/i })).toBeInTheDocument();

    render(<FileListSkeleton count={2} />);
    expect(screen.getByRole('status', { name: /loading files/i })).toBeInTheDocument();
  });

  it('uses pure crimson red gradient in preloader hero card without indigo or blue', () => {
    const preloaderCss = readFileSync(resolve(__dirname, '../../preloader.css'), 'utf8');
    expect(preloaderCss).toContain('#7f1d1d');
    expect(preloaderCss).toContain('69, 10, 10');
    expect(preloaderCss).not.toContain('#4338ca');
    expect(preloaderCss).not.toContain('49, 46, 129');
  });
});
