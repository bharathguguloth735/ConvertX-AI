import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { AdminAiAnalyticsView } from '../AdminAiAnalyticsView';

describe('AdminAiAnalyticsView Tests', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders loading state and then telemetry cards', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        total_requests: 8420,
        tokens_consumed: {
          prompt_tokens: 2400000,
          completion_tokens: 1100000,
          total: 3500000,
        },
        estimated_cost_usd: 1.02,
        cache_hit_rate: 0.42,
        average_latency_ms: 115.4,
        provider_health: {
          groq: { available: true, failures: 0 },
          gemini: { available: true, failures: 0 },
          openai: { available: true, failures: 0 },
        },
        retrieval_benchmarks: {
          mrr: 0.89,
          recall_at_5: 0.95,
          ndcg_at_3: 0.92,
          mean_latency_ms: 16.2,
        },
      }),
    } as any);

    render(<AdminAiAnalyticsView />);

    await waitFor(() => {
      expect(screen.getByText('AI Usage & Real-Time Intelligence Analytics')).toBeInTheDocument();
    });

    expect(screen.getByText('Total Tokens')).toBeInTheDocument();
    expect(screen.getByText('Estimated Cost')).toBeInTheDocument();
    expect(screen.getByText('Cache Hit Rate')).toBeInTheDocument();
    expect(screen.getByText('Average Latency')).toBeInTheDocument();
    expect(screen.getByText('Multi-Provider Cascade & Circuit-Breaker Status')).toBeInTheDocument();
  });

  it('handles API fallback gracefully when endpoint is unreachable', async () => {
    vi.spyOn(global, 'fetch').mockRejectedValueOnce(new Error('Network error'));

    render(<AdminAiAnalyticsView />);

    await waitFor(() => {
      expect(screen.getByText('AI Usage & Real-Time Intelligence Analytics')).toBeInTheDocument();
    });

    // Should display fallback data gracefully
    expect(screen.getByText('Multi-Provider Cascade & Circuit-Breaker Status')).toBeInTheDocument();
  });
});
