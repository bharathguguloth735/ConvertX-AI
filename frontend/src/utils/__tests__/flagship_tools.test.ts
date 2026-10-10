import { describe, it, expect } from 'vitest';
import { ALL_TOOLS } from '../tools';

describe('Flagship Enterprise Tools Catalog', () => {
  it('should not contain deprecated separate pdf-sign, pdf-forms, or pdf-redact cards', () => {
    const signTool = ALL_TOOLS.find((t) => t.id === 'pdf-sign');
    const formsTool = ALL_TOOLS.find((t) => t.id === 'pdf-forms');
    const redactTool = ALL_TOOLS.find((t) => t.id === 'pdf-redact');
    expect(signTool).toBeUndefined();
    expect(formsTool).toBeUndefined();
    expect(redactTool).toBeUndefined();
  });

  it('should register pdf-edit with its own distinct route /tools/pdf/edit', () => {
    const tool = ALL_TOOLS.find((t) => t.id === 'pdf-edit');
    expect(tool).toBeDefined();
    expect(tool?.title).toBe('Edit PDF');
    expect(tool?.category).toBe('pdf');
    expect(tool?.route).toBe('/tools/pdf/edit');
    expect(tool?.acceptedFormats).toContain('pdf');
  });

  it('should register batch-converter with multiple accepted formats and route', () => {
    const tool = ALL_TOOLS.find((t) => t.id === 'batch-converter');
    expect(tool).toBeDefined();
    expect(tool?.title).toBe('Batch File Converter');
    expect(tool?.category).toBe('pdf');
    expect(tool?.route).toBe('/tools/batch-converter');
    expect(tool?.acceptedFormats).toEqual(expect.arrayContaining(['pdf', 'docx', 'jpg', 'png']));
    expect(tool?.isNew).toBe(true);
  });

  it('should maintain uniqueness across all tool IDs in the platform catalog', () => {
    const ids = ALL_TOOLS.map((t) => t.id);
    const uniqueIds = new Set(ids);
    expect(uniqueIds.size).toBe(ids.length);
  });

  it('should ensure all tools have valid non-empty route paths starting with /', () => {
    ALL_TOOLS.forEach((tool) => {
      expect(tool.route).toMatch(/^\/[a-zA-Z0-9\-_/?=&]+$/);
    });
  });
});
