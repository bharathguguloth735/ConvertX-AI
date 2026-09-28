// DocuFlow AI — Rating API Client
import apiClient from './client';

export interface SubmitRatingPayload {
  tool_type: string;
  category?: string;
  stars: number;
  comment?: string;
  session_id?: string;
}

export interface RatingSummaryItem {
  tool_type: string;
  avg_stars: number;
  total_ratings: number;
  star_breakdown: Record<string, number>;
}

export const ratingApi = {
  /**
   * Submit a star rating for a tool.
   * Works for both authenticated users and guests.
   */
  submitRating: async (payload: SubmitRatingPayload): Promise<void> => {
    await apiClient.post('/ratings', payload);
  },

  /**
   * Get average stars and total count per tool.
   * @param toolType  Optional filter for a specific tool
   */
  getSummary: async (
    toolType?: string
  ): Promise<{ summary: RatingSummaryItem[] }> => {
    const params = toolType ? { tool_type: toolType } : {};
    const { data } = await apiClient.get('/ratings/summary', { params });
    return data;
  },

  /**
   * Admin: get paginated full list of all ratings.
   */
  adminListRatings: async (params?: {
    page?: number;
    per_page?: number;
    tool_type?: string;
    min_stars?: number;
    max_stars?: number;
  }) => {
    const { data } = await apiClient.get('/ratings/admin', { params });
    return data;
  },

  /**
   * Admin: delete a rating by ID.
   */
  deleteRating: async (ratingId: string): Promise<void> => {
    await apiClient.delete(`/ratings/${ratingId}`);
  },
};

export default ratingApi;
