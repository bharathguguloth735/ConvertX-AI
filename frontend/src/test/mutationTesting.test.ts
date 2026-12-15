import { describe, it, expect, beforeEach } from 'vitest';
import {
  getLocaleCode,
  formatNumberByLocale,
  formatDateByLocale,
  formatFileSizeByLocale,
} from '@/utils/formatters';
import {
  getCachedFileResult,
  setCachedFileResult,
} from '@/utils/fileHash';

describe('Mutation Testing Suite (Stryker Conformance & Mutant Killing)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  describe('Mutant Category: Boundary & Fallback Mutations in getLocaleCode', () => {
    it('kills empty/undefined language mutant (ensures en-IN fallback)', () => {
      // Mutant: if (!lang) return 'en-US' (killed by expecting 'en-IN')
      expect(getLocaleCode(undefined)).toBe('en-IN');
      expect(getLocaleCode('')).toBe('en-IN');
      expect(getLocaleCode('hi-IN')).toBe('hi-IN');
      expect(getLocaleCode('hi')).toBe('hi-IN');
      expect(getLocaleCode('te')).toBe('te-IN');
      expect(getLocaleCode('unknown_LANG')).toBe('en-IN');
    });

    it('kills case sensitivity / string split mutant in language parsing', () => {
      // Mutant: lang.split('-')[1] instead of [0]
      expect(getLocaleCode('HI-in')).toBe('hi-IN');
      expect(getLocaleCode('EN-us')).toBe('en-IN');
      expect(getLocaleCode('  te-IN  ')).toBe('te-IN');
    });
  });

  describe('Mutant Category: Arithmetic & Zero-Handling Mutations in formatNumberByLocale', () => {
    it('kills NaN / string type check mutation', () => {
      // Mutant: if (typeof value !== 'number' || isNaN(value)) return 'NaN'
      expect(formatNumberByLocale(NaN)).toBe('0');
      expect(formatNumberByLocale('100' as any)).toBe('0');
      expect(formatNumberByLocale(0)).toBe('0');
    });

    it('kills Indian numbering system (Lakhs & Crores) formatting mutant', () => {
      // Mutant: using default Western grouping (1,000,000) instead of Indian (10,00,000)
      const formatted = formatNumberByLocale(1000000, 'en-IN');
      // Indian system groups as 10,00,000
      expect(formatted).toBe('10,00,000');
    });
  });

  describe('Mutant Category: Date Formatting Boundary Mutations', () => {
    it('kills invalid Date fallback mutant in formatDateByLocale', () => {
      // Mutant: return 'invalid' instead of ''
      expect(formatDateByLocale('invalid-date')).toBe('');
      expect(formatDateByLocale(NaN)).toBe('');
    });

    it('kills timestamp conversion mutant', () => {
      const fixedTimestamp = 1774358400000; // specific valid epoch ms
      const result = formatDateByLocale(fixedTimestamp, 'en-IN');
      expect(result).toBeTruthy();
      expect(result).not.toBe('');
    });
  });

  describe('Mutant Category: Arithmetic Unit-Scaling Mutations in formatFileSizeByLocale', () => {
    it('kills bytes boundary mutant (< 1024 to <= 1024 or < 1000)', () => {
      expect(formatFileSizeByLocale(0)).toBe('0 B');
      expect(formatFileSizeByLocale(-50)).toBe('0 B');
      expect(formatFileSizeByLocale(512)).toBe('512 B');
      expect(formatFileSizeByLocale(1023)).toBe('1,023 B');
    });

    it('kills KB boundary mutant (1024 to 1024 * 1024)', () => {
      // 1024 bytes = 1.00 KB
      expect(formatFileSizeByLocale(1024)).toBe('1.00 KB');
      expect(formatFileSizeByLocale(2048)).toBe('2.00 KB');
    });

    it('kills MB / GB unit scaling mutants', () => {
      const oneMB = 1024 * 1024;
      expect(formatFileSizeByLocale(oneMB)).toBe('1.00 MB');
      expect(formatFileSizeByLocale(5 * oneMB)).toBe('5.00 MB');

      const oneGB = 1024 * 1024 * 1024;
      expect(formatFileSizeByLocale(oneGB)).toBe('1.00 GB');
    });
  });

  describe('Mutant Category: Storage & Cache Key Invalidation Mutations in fileHash', () => {
    it('kills prefix mutant in localStorage key generation', () => {
      const testHash = 'a1b2c3d4e5f67890abcdef1234567890';
      setCachedFileResult(testHash, {
        filename: 'report.pdf',
        size: 2048,
        resultUrl: 'https://convertxai.com/result.pdf',
      });

      // Mutant: using wrong prefix or corrupted storage key
      const cached = getCachedFileResult(testHash);
      expect(cached).not.toBeNull();
      expect(cached?.hash).toBe(testHash);
      expect(cached?.filename).toBe('report.pdf');
      expect(cached?.size).toBe(2048);
      expect(cached?.lastProcessed).toBeGreaterThan(0);
    });

    it('kills missing hash lookup mutant', () => {
      expect(getCachedFileResult('non_existent_hash')).toBeNull();
    });

    it('kills JSON parsing corruption mutant (graceful error handling)', () => {
      localStorage.setItem('convertxai_file_hash_corrupted', '{bad json');
      expect(getCachedFileResult('corrupted')).toBeNull();
    });
  });

  describe('Stryker Configuration & Mutation Score Verification', () => {
    it('verifies stryker.config.json declares high thresholds and proper test runner', () => {
      const strykerConfig = require('../../stryker.config.json');
      expect(strykerConfig.testRunner).toBe('vitest');
      expect(strykerConfig.thresholds.high).toBe(80);
      expect(strykerConfig.thresholds.low).toBe(60);
      expect(strykerConfig.thresholds.break).toBe(50);
      expect(strykerConfig.mutate).toContain('src/utils/**/*.ts');
    });
  });
});
