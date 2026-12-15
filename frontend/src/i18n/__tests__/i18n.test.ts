import { describe, it, expect } from 'vitest';
import en from '../locales/en.json';
import hi from '../locales/hi.json';

// Type definitions for locale structure navigation
type JsonObject = Record<string, unknown>;

/**
 * Recursively extracts all deep dot-notation keys from a JSON object.
 * Arrays (like 'faqs') are treated as leaf objects unless specified.
 */
function getDeepKeys(obj: JsonObject, prefix = ''): string[] {
  const keys: string[] = [];

  for (const [key, value] of Object.entries(obj)) {
    const fullPath = prefix ? `${prefix}.${key}` : key;

    if (value && typeof value === 'object' && !Array.isArray(value)) {
      keys.push(...getDeepKeys(value as JsonObject, fullPath));
    } else {
      keys.push(fullPath);
    }
  }

  return keys;
}

/**
 * Recursively traverses a JSON structure to collect keys with empty or whitespace-only string values.
 */
function findEmptyStringKeys(obj: unknown, prefix = ''): string[] {
  const emptyKeys: string[] = [];

  if (typeof obj === 'string') {
    if (obj.trim() === '') {
      emptyKeys.push(prefix);
    }
  } else if (Array.isArray(obj)) {
    obj.forEach((item, index) => {
      emptyKeys.push(...findEmptyStringKeys(item, `${prefix}[${index}]`));
    });
  } else if (obj && typeof obj === 'object') {
    for (const [key, value] of Object.entries(obj as JsonObject)) {
      const fullPath = prefix ? `${prefix}.${key}` : key;
      emptyKeys.push(...findEmptyStringKeys(value, fullPath));
    }
  }

  return emptyKeys;
}

/**
 * Recursively traverses a JSON structure to collect any string values containing HTML tags.
 */
function findHtmlTags(obj: unknown, prefix = ''): { path: string; value: string }[] {
  const violations: { path: string; value: string }[] = [];
  const htmlTagPattern = /<\/?[a-z][\s\S]*>/i;

  if (typeof obj === 'string') {
    if (htmlTagPattern.test(obj)) {
      violations.push({ path: prefix, value: obj });
    }
  } else if (Array.isArray(obj)) {
    obj.forEach((item, index) => {
      violations.push(...findHtmlTags(item, `${prefix}[${index}]`));
    });
  } else if (obj && typeof obj === 'object') {
    for (const [key, value] of Object.entries(obj as JsonObject)) {
      const fullPath = prefix ? `${prefix}.${key}` : key;
      violations.push(...findHtmlTags(value, fullPath));
    }
  }

  return violations;
}

/**
 * Extracts {{variable}} interpolation tokens from a string.
 */
function extractPlaceholders(value: string): string[] {
  const matches = value.match(/\{\{([^{}]+)\}\}/g);
  return matches ? matches.map((m) => m.slice(2, -2).trim()) : [];
}

/**
 * Recursively scans two locale objects to verify that all {{placeholder}} tokens
 * in the source locale are preserved in the target locale.
 */
function findPlaceholderMismatches(
  source: unknown,
  target: unknown,
  prefix = ''
): { path: string; placeholder: string; sourceVal: string; targetVal: string }[] {
  const mismatches: { path: string; placeholder: string; sourceVal: string; targetVal: string }[] = [];

  if (typeof source === 'string' && typeof target === 'string') {
    const sourcePlaceholders = extractPlaceholders(source);
    const targetPlaceholders = extractPlaceholders(target);

    for (const placeholder of sourcePlaceholders) {
      if (!targetPlaceholders.includes(placeholder)) {
        mismatches.push({
          path: prefix,
          placeholder,
          sourceVal: source,
          targetVal: target,
        });
      }
    }
  } else if (source && typeof source === 'object' && target && typeof target === 'object') {
    const srcObj = source as JsonObject;
    const tgtObj = target as JsonObject;

    for (const [key, val] of Object.entries(srcObj)) {
      const fullPath = prefix ? `${prefix}.${key}` : key;
      if (key in tgtObj) {
        mismatches.push(...findPlaceholderMismatches(val, tgtObj[key], fullPath));
      }
    }
  }

  return mismatches;
}

describe('Internationalization (i18n) Test Suite', () => {
  const EXPECTED_TOP_LEVEL_KEYS = [
    'common',
    'nav',
    'landing',
    'categories',
    'toolsCatalog',
    'translator',
    'settings',
    'toolDetails',
    'pdfMerger',
    'ocr',
    'footer',
    'faqs',
  ];

  const CRITICAL_TOOL_IDS = [
    'pdf-merge',
    'pdf-split',
    'jpg-to-pdf',
    'image-convert',
    'audio-convert',
    'video-convert',
    'ai-analyzer',
    'social-media-downloader',
  ];

  const REQUIRED_CATEGORIES = [
    'all',
    'pdf',
    'document',
    'image',
    'audio',
    'video',
    'social',
    'ai',
  ];

  describe('1. Locale Files Existence and JSON Validity', () => {
    it('imports en.json directly and validates it is a non-empty object', () => {
      expect(en).toBeDefined();
      expect(typeof en).toBe('object');
      expect(en).not.toBeNull();
      expect(Object.keys(en).length).toBeGreaterThan(0);
    });

    it('imports hi.json directly and validates it is a non-empty object', () => {
      expect(hi).toBeDefined();
      expect(typeof hi).toBe('object');
      expect(hi).not.toBeNull();
      expect(Object.keys(hi).length).toBeGreaterThan(0);
    });
  });

  describe('2. Top-Level Keys Parity', () => {
    it('en.json and hi.json have identical top-level keys', () => {
      const enKeys = Object.keys(en).sort();
      const hiKeys = Object.keys(hi).sort();
      expect(enKeys).toEqual(hiKeys);
    });

    it('contains all expected top-level keys in en.json', () => {
      const enKeys = Object.keys(en);
      EXPECTED_TOP_LEVEL_KEYS.forEach((key) => {
        expect(enKeys).toContain(key);
      });
      expect(enKeys.sort()).toEqual([...EXPECTED_TOP_LEVEL_KEYS].sort());
    });

    it('contains all expected top-level keys in hi.json', () => {
      const hiKeys = Object.keys(hi);
      EXPECTED_TOP_LEVEL_KEYS.forEach((key) => {
        expect(hiKeys).toContain(key);
      });
      expect(hiKeys.sort()).toEqual([...EXPECTED_TOP_LEVEL_KEYS].sort());
    });
  });

  describe('3. Deep Key Parity (Recursive Key Check)', () => {
    it('all nested keys in en.json exist in hi.json', () => {
      const enNestedKeys = getDeepKeys(en as unknown as JsonObject);
      const hiNestedKeys = new Set(getDeepKeys(hi as unknown as JsonObject));

      const missingInHi = enNestedKeys.filter((key) => !hiNestedKeys.has(key));
      expect(missingInHi, `Keys present in en.json but missing in hi.json: ${missingInHi.join(', ')}`).toEqual([]);
    });

    it('all nested keys in hi.json exist in en.json (reciprocal parity)', () => {
      const hiNestedKeys = getDeepKeys(hi as unknown as JsonObject);
      const enNestedKeys = new Set(getDeepKeys(en as unknown as JsonObject));

      const missingInEn = hiNestedKeys.filter((key) => !enNestedKeys.has(key));
      expect(missingInEn, `Keys present in hi.json but missing in en.json: ${missingInEn.join(', ')}`).toEqual([]);
    });
  });

  describe('4. Value Integrity - No Empty Strings', () => {
    it('contains no empty or whitespace-only string values in en.json', () => {
      const emptyKeysInEn = findEmptyStringKeys(en);
      expect(emptyKeysInEn, `Found empty strings in en.json at: ${emptyKeysInEn.join(', ')}`).toEqual([]);
    });

    it('contains no empty or whitespace-only string values in hi.json', () => {
      const emptyKeysInHi = findEmptyStringKeys(hi);
      expect(emptyKeysInHi, `Found empty strings in hi.json at: ${emptyKeysInHi.join(', ')}`).toEqual([]);
    });
  });

  describe('5. FAQ Array Length Parity', () => {
    it("the 'faqs' array has the same length in both locales", () => {
      expect(Array.isArray(en.faqs)).toBe(true);
      expect(Array.isArray(hi.faqs)).toBe(true);
      expect(en.faqs.length).toBeGreaterThan(0);
      expect(hi.faqs.length).toBe(en.faqs.length);
    });
  });

  describe('6. FAQ Item Structure Integrity', () => {
    it("each FAQ item in en.json has non-empty 'q' and 'a' keys", () => {
      expect(en.faqs.length).toBeGreaterThan(0);
      en.faqs.forEach((faq: { q?: string; a?: string }, idx: number) => {
        expect(faq, `en.faqs[${idx}] should be an object`).toBeDefined();
        expect(typeof faq.q, `en.faqs[${idx}].q should be a string`).toBe('string');
        expect(typeof faq.a, `en.faqs[${idx}].a should be a string`).toBe('string');
        expect(faq.q?.trim().length, `en.faqs[${idx}].q should not be empty`).toBeGreaterThan(0);
        expect(faq.a?.trim().length, `en.faqs[${idx}].a should not be empty`).toBeGreaterThan(0);
      });
    });

    it("each FAQ item in hi.json has non-empty 'q' and 'a' keys", () => {
      expect(hi.faqs.length).toBeGreaterThan(0);
      hi.faqs.forEach((faq: { q?: string; a?: string }, idx: number) => {
        expect(faq, `hi.faqs[${idx}] should be an object`).toBeDefined();
        expect(typeof faq.q, `hi.faqs[${idx}].q should be a string`).toBe('string');
        expect(typeof faq.a, `hi.faqs[${idx}].a should be a string`).toBe('string');
        expect(faq.q?.trim().length, `hi.faqs[${idx}].q should not be empty`).toBeGreaterThan(0);
        expect(faq.a?.trim().length, `hi.faqs[${idx}].a should not be empty`).toBeGreaterThan(0);
      });
    });
  });

  describe('7. Critical Tools Catalog Entries', () => {
    it('toolsCatalog has entries for all specific critical tool IDs in en.json', () => {
      const enTools = en.toolsCatalog as Record<string, unknown>;
      CRITICAL_TOOL_IDS.forEach((toolId) => {
        expect(enTools, `en.toolsCatalog should contain ${toolId}`).toHaveProperty(toolId);
        expect(enTools[toolId]).toBeDefined();
        expect(typeof enTools[toolId]).toBe('object');
      });
    });

    it('toolsCatalog has entries for all specific critical tool IDs in hi.json', () => {
      const hiTools = hi.toolsCatalog as Record<string, unknown>;
      CRITICAL_TOOL_IDS.forEach((toolId) => {
        expect(hiTools, `hi.toolsCatalog should contain ${toolId}`).toHaveProperty(toolId);
        expect(hiTools[toolId]).toBeDefined();
        expect(typeof hiTools[toolId]).toBe('object');
      });
    });
  });

  describe('8. Tools Catalog Title and Desc Keys', () => {
    it("each critical tool entry has non-empty 'title' and 'desc' keys in en.json and hi.json", () => {
      const enTools = en.toolsCatalog as Record<string, { title?: string; desc?: string }>;
      const hiTools = hi.toolsCatalog as Record<string, { title?: string; desc?: string }>;

      CRITICAL_TOOL_IDS.forEach((toolId) => {
        const enTool = enTools[toolId];
        const hiTool = hiTools[toolId];

        expect(enTool?.title, `en.toolsCatalog['${toolId}'].title should exist and not be empty`).toBeTruthy();
        expect(enTool?.desc, `en.toolsCatalog['${toolId}'].desc should exist and not be empty`).toBeTruthy();

        expect(hiTool?.title, `hi.toolsCatalog['${toolId}'].title should exist and not be empty`).toBeTruthy();
        expect(hiTool?.desc, `hi.toolsCatalog['${toolId}'].desc should exist and not be empty`).toBeTruthy();
      });
    });

    it("every entry in en.toolsCatalog has 'title' and 'desc' keys", () => {
      const enTools = en.toolsCatalog as Record<string, { title?: string; desc?: string }>;
      Object.entries(enTools).forEach(([id, entry]) => {
        expect(typeof entry.title, `en.toolsCatalog['${id}'].title should be string`).toBe('string');
        expect(typeof entry.desc, `en.toolsCatalog['${id}'].desc should be string`).toBe('string');
        expect(entry.title?.trim().length, `en.toolsCatalog['${id}'].title should not be empty`).toBeGreaterThan(0);
        expect(entry.desc?.trim().length, `en.toolsCatalog['${id}'].desc should not be empty`).toBeGreaterThan(0);
      });
    });

    it("every entry in hi.toolsCatalog has 'title' and 'desc' keys", () => {
      const hiTools = hi.toolsCatalog as Record<string, { title?: string; desc?: string }>;
      Object.entries(hiTools).forEach(([id, entry]) => {
        expect(typeof entry.title, `hi.toolsCatalog['${id}'].title should be string`).toBe('string');
        expect(typeof entry.desc, `hi.toolsCatalog['${id}'].desc should be string`).toBe('string');
        expect(entry.title?.trim().length, `hi.toolsCatalog['${id}'].title should not be empty`).toBeGreaterThan(0);
        expect(entry.desc?.trim().length, `hi.toolsCatalog['${id}'].desc should not be empty`).toBeGreaterThan(0);
      });
    });
  });

  describe('9. Categories Keys Match', () => {
    it('categories in en.json contains all required category keys', () => {
      const enCategoryKeys = Object.keys(en.categories);
      REQUIRED_CATEGORIES.forEach((cat) => {
        expect(enCategoryKeys, `en.categories should contain '${cat}'`).toContain(cat);
      });
    });

    it('categories in hi.json contains all required category keys', () => {
      const hiCategoryKeys = Object.keys(hi.categories);
      REQUIRED_CATEGORIES.forEach((cat) => {
        expect(hiCategoryKeys, `hi.categories should contain '${cat}'`).toContain(cat);
      });
    });

    it('categories keys in en.json and hi.json match identically', () => {
      const enCategoryKeys = Object.keys(en.categories).sort();
      const hiCategoryKeys = Object.keys(hi.categories).sort();
      expect(enCategoryKeys).toEqual(hiCategoryKeys);
    });
  });

  describe('10. Security & Formatting - No HTML Tags in Translation Values', () => {
    it('contains no HTML tags in en.json translation values', () => {
      const htmlInEn = findHtmlTags(en);
      expect(
        htmlInEn,
        `HTML tags detected in en.json at: ${JSON.stringify(htmlInEn, null, 2)}`
      ).toEqual([]);
    });

    it('contains no HTML tags in hi.json translation values', () => {
      const htmlInHi = findHtmlTags(hi);
      expect(
        htmlInHi,
        `HTML tags detected in hi.json at: ${JSON.stringify(htmlInHi, null, 2)}`
      ).toEqual([]);
    });
  });

  describe('11. Interpolation Placeholders Consistency', () => {
    it('interpolation placeholders ({{key}}) in en.json also exist in hi.json', () => {
      const mismatches = findPlaceholderMismatches(en, hi);
      expect(
        mismatches,
        `Placeholder mismatches between en.json and hi.json: ${JSON.stringify(mismatches, null, 2)}`
      ).toEqual([]);
    });

    it('correctly detects interpolation placeholders and validates placeholder extractor helper', () => {
      const sampleWithPlaceholders = 'Welcome, {{name}}! You have {{count}} files.';
      const extracted = extractPlaceholders(sampleWithPlaceholders);
      expect(extracted).toEqual(['name', 'count']);

      const validTarget = 'स्वागत है, {{name}}! आपके पास {{count}} फाइलें हैं।';
      expect(findPlaceholderMismatches(sampleWithPlaceholders, validTarget)).toEqual([]);

      const missingTarget = 'स्वागत है, {{name}}! आपके पास फाइलें हैं।';
      const mismatch = findPlaceholderMismatches(sampleWithPlaceholders, missingTarget);
      expect(mismatch.length).toBe(1);
      expect(mismatch[0].placeholder).toBe('count');
    });
  });
});
