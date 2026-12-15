import { describe, it, expect, vi, beforeEach } from 'vitest';
import apiClient from '../client';
import { ratingApi } from '../ratingApi';

vi.mock('../client', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('ratingApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('submitRating', () => {
    it('should POST to /ratings with correct payload', async () => {
      (apiClient.post as any).mockResolvedValue({ data: {} });
      await ratingApi.submitRating({
        tool_type: 'pdf-merge',
        stars: 5,
        comment: 'Great tool!',
        session_id: 'sess-123',
      });
      expect(apiClient.post).toHaveBeenCalledWith('/ratings', {
        tool_type: 'pdf-merge',
        stars: 5,
        comment: 'Great tool!',
        session_id: 'sess-123',
      });
    });

    it('should handle optional fields', async () => {
      (apiClient.post as any).mockResolvedValue({ data: {} });
      await ratingApi.submitRating({ tool_type: 'ocr', stars: 3 });
      expect(apiClient.post).toHaveBeenCalledWith('/ratings', {
        tool_type: 'ocr',
        stars: 3,
      });
    });
  });

  describe('getSummary', () => {
    it('should GET /ratings/summary without params when no toolType given', async () => {
      const mockData = { summary: [{ tool_type: 'ocr', avg_stars: 4.2, total_ratings: 10, star_breakdown: {} }] };
      (apiClient.get as any).mockResolvedValue({ data: mockData });
      const result = await ratingApi.getSummary();
      expect(apiClient.get).toHaveBeenCalledWith('/ratings/summary', { params: {} });
      expect(result.summary).toHaveLength(1);
    });

    it('should pass tool_type as query param when provided', async () => {
      (apiClient.get as any).mockResolvedValue({ data: { summary: [] } });
      await ratingApi.getSummary('pdf-merge');
      expect(apiClient.get).toHaveBeenCalledWith('/ratings/summary', { params: { tool_type: 'pdf-merge' } });
    });
  });

  describe('adminListRatings', () => {
    it('should GET /ratings/admin with pagination and filter params', async () => {
      (apiClient.get as any).mockResolvedValue({ data: { items: [], total: 0 } });
      await ratingApi.adminListRatings({ page: 2, per_page: 20, min_stars: 3 });
      expect(apiClient.get).toHaveBeenCalledWith('/ratings/admin', {
        params: { page: 2, per_page: 20, min_stars: 3 },
      });
    });
  });

  describe('deleteRating', () => {
    it('should DELETE /ratings/:id', async () => {
      (apiClient.delete as any).mockResolvedValue({ data: {} });
      await ratingApi.deleteRating('rating-abc');
      expect(apiClient.delete).toHaveBeenCalledWith('/ratings/rating-abc');
    });
  });
});
