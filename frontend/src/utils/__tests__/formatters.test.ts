import { describe, it, expect } from 'vitest';
import {
  formatNumberByLocale,
  formatDateByLocale,
  formatFileSizeByLocale,
  getLocaleCode,
} from '../formatters';

describe('formatters utility', () => {
  describe('getLocaleCode', () => {
    it('maps language shortcodes to Indian BCP-47 locales', () => {
      expect(getLocaleCode('en')).toBe('en-IN');
      expect(getLocaleCode('hi')).toBe('hi-IN');
      expect(getLocaleCode('te')).toBe('te-IN');
      expect(getLocaleCode('unknown')).toBe('en-IN');
      expect(getLocaleCode('')).toBe('en-IN');
    });
  });

  describe('formatNumberByLocale', () => {
    it('formats numbers with Indian lakhs/crores formatting in en-IN', () => {
      const formatted = formatNumberByLocale(100000, 'en');
      // In en-IN 100000 is 1,00,000
      expect(formatted).toBe('1,00,000');
    });

    it('handles zero and invalid inputs gracefully', () => {
      expect(formatNumberByLocale(0)).toBe('0');
      expect(formatNumberByLocale(NaN)).toBe('0');
    });
  });

  describe('formatDateByLocale', () => {
    it('formats date correctly for Indian locales', () => {
      const testDate = new Date('2026-11-22T10:00:00Z');
      const formatted = formatDateByLocale(testDate, 'en');
      expect(formatted).toBeDefined();
      expect(formatted.length).toBeGreaterThan(0);
    });

    it('returns empty string on invalid dates', () => {
      expect(formatDateByLocale('invalid-date')).toBe('');
    });
  });

  describe('formatFileSizeByLocale', () => {
    it('formats bytes into readable units', () => {
      expect(formatFileSizeByLocale(0)).toBe('0 B');
      expect(formatFileSizeByLocale(512)).toBe('512 B');
      expect(formatFileSizeByLocale(1024)).toBe('1.00 KB');
      expect(formatFileSizeByLocale(1048576)).toBe('1.00 MB');
      expect(formatFileSizeByLocale(1073741824)).toBe('1.00 GB');
    });
  });
});
