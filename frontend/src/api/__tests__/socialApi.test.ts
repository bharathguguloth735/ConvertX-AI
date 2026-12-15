import { describe, it, expect, vi, beforeEach } from 'vitest';
import apiClient from '../client';
import { socialApi } from '../socialApi';

vi.mock('../client', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

describe('socialApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('validateUrl', () => {
    it('should POST to /social/validate and return validation result', async () => {
      const mockResponse = { valid: true, platform: 'youtube', message: 'Valid URL' };
      (apiClient.post as any).mockResolvedValue({ data: mockResponse });
      const result = await socialApi.validateUrl('https://youtube.com/watch?v=abc');
      expect(apiClient.post).toHaveBeenCalledWith('/social/validate', { url: 'https://youtube.com/watch?v=abc' });
      expect(result.valid).toBe(true);
      expect(result.platform).toBe('youtube');
    });
  });

  describe('analyzeUrl', () => {
    it('should POST to /social/analyze with url and optional platform', async () => {
      (apiClient.post as any).mockResolvedValue({ data: { title: 'Test Video' } });
      await socialApi.analyzeUrl('https://example.com/video', 'youtube');
      expect(apiClient.post).toHaveBeenCalledWith('/social/analyze', { url: 'https://example.com/video', platform: 'youtube' });
    });

    it('should work without platform parameter', async () => {
      (apiClient.post as any).mockResolvedValue({ data: { title: 'Test' } });
      await socialApi.analyzeUrl('https://example.com/video');
      expect(apiClient.post).toHaveBeenCalledWith('/social/analyze', { url: 'https://example.com/video', platform: undefined });
    });
  });

  describe('getMediaDetails', () => {
    it('should GET /social/media/:id', async () => {
      (apiClient.get as any).mockResolvedValue({ data: { id: 'media-1', title: 'Video' } });
      const result = await socialApi.getMediaDetails('media-1');
      expect(apiClient.get).toHaveBeenCalledWith('/social/media/media-1');
      expect(result.id).toBe('media-1');
    });
  });

  describe('downloadMedia', () => {
    it('should POST to /social/download with media_id and option_id', async () => {
      const mockResp = { download_id: 'd1', download_url: '/dl/d1', filename: 'video.mp4', file_size: 1024, status: 'ready' };
      (apiClient.post as any).mockResolvedValue({ data: mockResp });
      const result = await socialApi.downloadMedia('media-1', 'opt-720p');
      expect(apiClient.post).toHaveBeenCalledWith('/social/download', { media_id: 'media-1', option_id: 'opt-720p' });
      expect(result.filename).toBe('video.mp4');
    });
  });

  describe('getHistory', () => {
    it('should GET /social/history and return items array', async () => {
      (apiClient.get as any).mockResolvedValue({ data: { items: [{ id: '1' }, { id: '2' }] } });
      const result = await socialApi.getHistory();
      expect(apiClient.get).toHaveBeenCalledWith('/social/history');
      expect(result).toHaveLength(2);
    });

    it('should return empty array when items is undefined', async () => {
      (apiClient.get as any).mockResolvedValue({ data: {} });
      const result = await socialApi.getHistory();
      expect(result).toEqual([]);
    });
  });
});
