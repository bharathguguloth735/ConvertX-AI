import { describe, it, expect, beforeEach } from 'vitest';
import {
  computeFileSHA256,
  getCachedFileResult,
  setCachedFileResult,
} from '../fileHash';

describe('fileHash utility', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  describe('computeFileSHA256', () => {
    it('computes a consistent, 64-character hex SHA-256 hash for a given text file', async () => {
      const file = new File(['Hello ConvertXAI'], 'test.txt', { type: 'text/plain' });
      const hash = await computeFileSHA256(file);

      expect(typeof hash).toBe('string');
      expect(hash).toHaveLength(64);
      expect(/^[0-9a-f]{64}$/.test(hash)).toBe(true);

      // Deterministic check
      const hash2 = await computeFileSHA256(file);
      expect(hash2).toBe(hash);
    });

    it('generates distinct hashes for different contents', async () => {
      const file1 = new File(['Document Content A'], 'docA.txt', { type: 'text/plain' });
      const file2 = new File(['Document Content B'], 'docB.txt', { type: 'text/plain' });

      const hash1 = await computeFileSHA256(file1);
      const hash2 = await computeFileSHA256(file2);

      expect(hash1).not.toBe(hash2);
    });

    it('handles empty Blob correctly', async () => {
      const emptyBlob = new Blob([]);
      const hash = await computeFileSHA256(emptyBlob);

      // SHA-256 of empty input is well-known standard
      expect(hash).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    });
  });

  describe('getCachedFileResult and setCachedFileResult', () => {
    it('returns null when querying an un-cached file hash', () => {
      const result = getCachedFileResult('non_existent_hash');
      expect(result).toBeNull();
    });

    it('stores and retrieves cached file conversion metadata with timestamp', () => {
      const testHash = 'a1b2c3d4e5f6';
      setCachedFileResult(testHash, {
        filename: 'report.pdf',
        size: 1048576,
        resultUrl: 'https://convertx.ai/download/report_converted.docx',
        metadata: { pages: 5, quality: 'high' },
      });

      const retrieved = getCachedFileResult(testHash);
      expect(retrieved).not.toBeNull();
      expect(retrieved?.hash).toBe(testHash);
      expect(retrieved?.filename).toBe('report.pdf');
      expect(retrieved?.size).toBe(1048576);
      expect(retrieved?.resultUrl).toBe('https://convertx.ai/download/report_converted.docx');
      expect(retrieved?.metadata?.pages).toBe(5);
      expect(typeof retrieved?.lastProcessed).toBe('number');
      expect(Date.now() - (retrieved?.lastProcessed || 0)).toBeLessThan(5000);
    });

    it('gracefully handles corrupted JSON data in localStorage without throwing', () => {
      localStorage.setItem('convertxai_file_hash_corrupt', 'not-valid-json{{{');
      const retrieved = getCachedFileResult('corrupt');
      expect(retrieved).toBeNull();
    });
  });
});
