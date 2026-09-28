import { describe, it, expect } from 'vitest';
import {
  validatePasswordStrength,
  formatBytes,
  isValidMimeType,
  sanitizeFileName,
} from '../validation';

describe('validation utilities', () => {
  describe('validatePasswordStrength', () => {
    it('flags passwords that are too short', () => {
      const res = validatePasswordStrength('Abc1');
      expect(res.isValid).toBe(false);
      expect(res.errors).toContain('Password must be at least 8 characters long');
    });

    it('flags passwords missing uppercase letters', () => {
      const res = validatePasswordStrength('password123');
      expect(res.isValid).toBe(false);
      expect(res.errors).toContain('Password must contain at least one uppercase letter');
    });

    it('flags passwords missing digits', () => {
      const res = validatePasswordStrength('PasswordOnly');
      expect(res.isValid).toBe(false);
      expect(res.errors).toContain('Password must contain at least one number');
    });

    it('passes strong passwords meeting all requirements', () => {
      const res = validatePasswordStrength('SecurePass123!');
      expect(res.isValid).toBe(true);
      expect(res.errors).toHaveLength(0);
      expect(res.score).toBe(4);
    });
  });

  describe('formatBytes', () => {
    it('formats 0 bytes', () => {
      expect(formatBytes(0)).toBe('0 B');
    });

    it('formats kilobyte values', () => {
      expect(formatBytes(1024)).toBe('1 KB');
      expect(formatBytes(2048)).toBe('2 KB');
    });

    it('formats megabyte values', () => {
      expect(formatBytes(1024 * 1024 * 5.5)).toBe('5.5 MB');
    });

    it('formats gigabyte values', () => {
      expect(formatBytes(1024 * 1024 * 1024 * 2)).toBe('2 GB');
    });
  });

  describe('isValidMimeType', () => {
    it('accepts matching mime types', () => {
      expect(isValidMimeType('application/pdf', ['application/pdf', 'image/'])).toBe(true);
      expect(isValidMimeType('image/png', ['application/pdf', 'image/'])).toBe(true);
      expect(isValidMimeType('video/mp4', ['video/'])).toBe(true);
    });

    it('rejects non-matching mime types', () => {
      expect(isValidMimeType('application/x-msdownload', ['image/', 'audio/'])).toBe(false);
      expect(isValidMimeType('', ['image/'])).toBe(false);
    });
  });

  describe('sanitizeFileName', () => {
    it('cleans special and unsafe characters', () => {
      expect(sanitizeFileName('my file (1).pdf')).toBe('my_file__1_.pdf');
      expect(sanitizeFileName('../../etc/passwd')).toBe('.._.._etc_passwd');
      expect(sanitizeFileName('normal_name-123.jpg')).toBe('normal_name-123.jpg');
    });
  });
});
