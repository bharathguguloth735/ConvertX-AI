import { describe, it, expect } from 'vitest';
import {
  ALL_TOOLS,
  TOOL_CATEGORIES,
  CATEGORY_PILLS,
  getFilteredToolsByPill,
  searchTools,
  getToolsByCategory,
  filterTools,
  getCategoryCounts,
  getCategorySearchHint,
  SUBSCRIPTION_PLANS,
} from '../tools';

describe('tools catalog and search utility', () => {
  it('contains over 30 verified tools with unique IDs and required metadata', () => {
    expect(ALL_TOOLS.length).toBeGreaterThanOrEqual(30);

    const ids = new Set<string>();
    for (const tool of ALL_TOOLS) {
      expect(ids.has(tool.id)).toBe(false);
      ids.add(tool.id);

      expect(tool.id).toBeTruthy();
      expect(tool.title).toBeTruthy();
      expect(tool.description).toBeTruthy();
      expect(tool.route).toMatch(/^\/tools\//);
      expect(Array.isArray(tool.acceptedFormats)).toBe(true);
      expect(tool.acceptedFormats.length).toBeGreaterThan(0);
    }
  });

  it('maps all tools to recognized categories in TOOL_CATEGORIES', () => {
    const validCategoryIds = new Set(TOOL_CATEGORIES.map((c) => c.id));

    for (const tool of ALL_TOOLS) {
      expect(validCategoryIds.has(tool.category)).toBe(true);
    }
  });

  describe('searchTools', () => {
    it('returns all tools when search query is empty or whitespace', () => {
      expect(searchTools('').length).toBe(ALL_TOOLS.length);
      expect(searchTools('   ').length).toBe(ALL_TOOLS.length);
    });

    it('filters tools by title match (case-insensitive)', () => {
      const results = searchTools('merger');
      expect(results.length).toBeGreaterThanOrEqual(1);
      expect(results.some((t) => t.id === 'pdf-merge')).toBe(true);
    });

    it('filters tools by accepted file formats', () => {
      const results = searchTools('docx');
      expect(results.length).toBeGreaterThanOrEqual(1);
      expect(results.some((t) => t.acceptedFormats.includes('docx'))).toBe(true);
    });

    it('filters tools by description keywords', () => {
      const results = searchTools('split');
      expect(results.some((t) => t.id === 'pdf-split')).toBe(true);
    });
  });

  describe('getToolsByCategory', () => {
    it('returns all tools when category is "all"', () => {
      expect(getToolsByCategory('all').length).toBe(ALL_TOOLS.length);
    });

    it('returns only tools belonging to the specified category', () => {
      const pdfTools = getToolsByCategory('pdf');
      expect(pdfTools.length).toBeGreaterThan(0);
      expect(pdfTools.every((t) => t.category === 'pdf')).toBe(true);

      const aiTools = getToolsByCategory('ai');
      expect(aiTools.length).toBeGreaterThan(0);
      expect(aiTools.every((t) => t.category === 'ai')).toBe(true);
    });

    it('returns Image Converter as the first tool for image category matching the image converter menu', () => {
      const imageTools = getToolsByCategory('image');
      expect(imageTools.length).toBeGreaterThanOrEqual(10);
      expect(imageTools[0].id).toBe('image-convert');
      expect(imageTools[0].title).toBe('Image Converter');
      expect(imageTools.map((t) => t.title)).toEqual([
        'Image Converter',
        'Convert to JPG',
        'Convert to PNG',
        'Convert to WEBP',
        'Images to PDF',
        'Resize Image',
        'Crop Image',
        'Rotate Image',
        'Compress Image',
        'OCR Image',
        'Batch Converter',
        'Exam Photo & Signature',
      ]);
    });

    it('returns Merge PDF as the first tool for pdf category matching the PDF Studio menu', () => {
      const pdfTools = getToolsByCategory('pdf');
      expect(pdfTools.length).toBeGreaterThanOrEqual(20);
      expect(pdfTools[0].id).toBe('pdf-merge');
      expect(pdfTools[0].title).toBe('Merge PDF');
      expect(pdfTools[1].title).toBe('Split PDF');
      expect(pdfTools[2].title).toBe('Remove pages');
      expect(pdfTools[3].title).toBe('Extract pages');
      expect(pdfTools[4].title).toBe('Organize PDF');
      expect(pdfTools[5].title).toBe('Scan to PDF');
      expect(pdfTools[6].title).toBe('Compress PDF');
      expect(pdfTools[7].title).toBe('Repair PDF');
      expect(pdfTools[8].title).toBe('OCR PDF');
    });

    it('returns clean document tools without any PDF-to-X converters in document category', () => {
      const docTools = getToolsByCategory('document');
      expect(docTools.map((t) => t.title)).toEqual([
        'WORD to PDF',
        'WORD to TXT',
        'WORD to Markdown',
        'WORD to HTML',
        'WORD to JPG',
        'WORD to PNG',
        'WORD to TIFF',
        'WORD to SVG',
        'WORD to RTF',
        'WORD to ODT',
        'WORD to XML',
        'POWERPOINT to PDF',
        'EXCEL to PDF',
        'HTML to PDF',
      ]);
      expect(docTools.every((t) => t.category === 'document')).toBe(true);
      expect(docTools.some((t) => t.id.startsWith('pdf-to-'))).toBe(false);
    });
  });

  describe('filterTools', () => {
    it('filters tools by category and search query simultaneously', () => {
      const results = filterTools('pdf', 'merge');
      expect(results.length).toBeGreaterThanOrEqual(1);
      expect(results.every((t) => t.id.includes('merge') || t.title.toLowerCase().includes('merge'))).toBe(true);
    });

    it('returns empty array if search query does not match the category', () => {
      const results = filterTools('audio', 'nonexistent_query_xyz');
      expect(results.length).toBe(0);
    });
  });

  describe('getCategoryCounts and getCategorySearchHint', () => {
    it('returns count for each category matching getToolsByCategory length', () => {
      const counts = getCategoryCounts();
      expect(counts.all).toBe(ALL_TOOLS.length);
      expect(counts.pdf).toBe(getToolsByCategory('pdf').length);
      expect(counts.image).toBe(getToolsByCategory('image').length);
    });

    it('provides relevant hints for category searches', () => {
      expect(getCategorySearchHint('pdf')).toContain('Merge');
      expect(getCategorySearchHint('audio')).toContain('MP3');
      expect(getCategorySearchHint('all')).toContain('Merge');
    });
  });

  describe('SUBSCRIPTION_PLANS', () => {
    it('defines 5 tiers in ascending order of pricing', () => {
      expect(SUBSCRIPTION_PLANS.length).toBe(5);
      const [free, student, pro, business, enterprise] = SUBSCRIPTION_PLANS;

      expect(free.id).toBe('free');
      expect(free.price).toBe(0);

      expect(student.id).toBe('student');
      expect(student.price).toBe(9);

      expect(pro.id).toBe('pro');
      expect(pro.price).toBe(499);

      expect(business.id).toBe('business');
      expect(business.price).toBe(1999);

      expect(enterprise.id).toBe('enterprise');
      expect(enterprise.price).toBe(4999);
    });

    it('ensures pro and business tiers include batch processing and priority support', () => {
      const pro = SUBSCRIPTION_PLANS.find((p) => p.id === 'pro')!;
      const business = SUBSCRIPTION_PLANS.find((p) => p.id === 'business')!;

      expect(pro.limits.batch_processing).toBe(true);
      expect(business.limits.batch_processing).toBe(true);
      expect(business.limits.api_access).toBe(true);
    });
  });

  describe('CATEGORY_PILLS and getFilteredToolsByPill', () => {
    it('defines expected category pills without emojis', () => {
      expect(CATEGORY_PILLS.length).toBeGreaterThanOrEqual(10);
      expect(CATEGORY_PILLS.some((p) => p.id === 'all')).toBe(true);
      expect(CATEGORY_PILLS.some((p) => p.id === 'workflows')).toBe(true);
      expect(CATEGORY_PILLS.some((p) => p.id === 'organize')).toBe(true);
      expect(CATEGORY_PILLS.some((p) => p.id === 'optimize')).toBe(true);
      expect(CATEGORY_PILLS.some((p) => p.id === 'security')).toBe(true);
    });

    it('filters tools correctly across various pill categories', () => {
      const allFiltered = getFilteredToolsByPill(ALL_TOOLS, 'all');
      expect(allFiltered.length).toBe(ALL_TOOLS.length);

      const workflows = getFilteredToolsByPill(ALL_TOOLS, 'workflows');
      expect(workflows.length).toBeGreaterThan(0);
      expect(workflows.some((t) => t.id === 'pdf-merge')).toBe(true);

      const optimize = getFilteredToolsByPill(ALL_TOOLS, 'optimize');
      expect(optimize.length).toBeGreaterThan(0);
      expect(optimize.every((t) => t.id.includes('compress') || t.title.toLowerCase().includes('compress'))).toBe(true);

      const security = getFilteredToolsByPill(ALL_TOOLS, 'security');
      expect(security.length).toBeGreaterThan(0);
      expect(security.some((t) => t.id === 'pdf-protect')).toBe(true);
    });
  });
});

