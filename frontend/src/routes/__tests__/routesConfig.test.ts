import { describe, it, expect } from 'vitest';
import { routesConfig } from '../routesConfig';

describe('Routes Configuration', () => {
  it('should have a root route (/)', () => {
    const root = routesConfig.find((r) => r.path === '/');
    expect(root).toBeDefined();
  });

  it('should have login and register routes', () => {
    const login = routesConfig.find((r) => r.path === '/login');
    const register = routesConfig.find((r) => r.path === '/register');
    expect(login).toBeDefined();
    expect(register).toBeDefined();
  });

  it('should have a dashboard route with nested children', () => {
    const dashboard = routesConfig.find((r) => r.path === '/dashboard');
    expect(dashboard).toBeDefined();
    expect(dashboard?.children).toBeDefined();
    expect(dashboard?.children?.length).toBeGreaterThanOrEqual(4);

    const childPaths = dashboard?.children?.map((c) => c.path ?? (c.index ? 'index' : ''));
    expect(childPaths).toContain('files');
    expect(childPaths).toContain('settings');
    expect(childPaths).toContain('usage');
  });

  it('should have all core PDF tool routes', () => {
    const pdfPaths = [
      '/tools/pdf/convert',
      '/tools/pdf/merge',
      '/tools/pdf/split',
      '/tools/pdf/compress',
      '/tools/pdf/rotate',
      '/tools/pdf/watermark',
      '/tools/pdf/protect',
      '/tools/pdf/unlock',
    ];
    for (const path of pdfPaths) {
      const route = routesConfig.find((r) => r.path === path);
      expect(route, `Missing route: ${path}`).toBeDefined();
    }
  });

  it('should have all AI tool routes', () => {
    const aiPaths = [
      '/tools/ai/analyzer',
      '/tools/ai/summarize',
      '/tools/ai/ask-document',
      '/tools/ai/invoice',
      '/tools/ai/resume',
      '/tools/ai/translate',
    ];
    for (const path of aiPaths) {
      const route = routesConfig.find((r) => r.path === path);
      expect(route, `Missing AI route: ${path}`).toBeDefined();
    }
  });

  it('should have media tool routes (image, audio, video)', () => {
    const mediaPaths = [
      '/tools/image/convert',
      '/tools/image/crop',
      '/tools/image/resize',
      '/tools/audio/cut',
      '/tools/audio/convert',
      '/tools/video/cut',
      '/tools/video/compress',
    ];
    for (const path of mediaPaths) {
      const route = routesConfig.find((r) => r.path === path);
      expect(route, `Missing media route: ${path}`).toBeDefined();
    }
  });

  it('should have legal pages', () => {
    const legalPaths = ['/privacy', '/terms', '/refund', '/cookies', '/accessibility'];
    for (const path of legalPaths) {
      const route = routesConfig.find((r) => r.path === path);
      expect(route, `Missing legal route: ${path}`).toBeDefined();
    }
  });

  it('should have mobile routes under /m', () => {
    const mobilePaths = ['/m', '/m/files', '/m/ai-chat', '/m/profile', '/m/tools'];
    for (const path of mobilePaths) {
      const route = routesConfig.find((r) => r.path === path);
      expect(route, `Missing mobile route: ${path}`).toBeDefined();
    }
  });

  it('should have a wildcard 404 catch-all route', () => {
    const catchAll = routesConfig.find((r) => r.path === '*');
    expect(catchAll).toBeDefined();
  });

  it('should not have duplicate paths', () => {
    const paths = routesConfig.map((r) => r.path).filter((p): p is string => Boolean(p));
    const uniquePaths = new Set(paths);
    expect(uniquePaths.size).toBe(paths.length);
    const duplicates = paths.filter((p, i) => paths.indexOf(p) !== i);
    expect(duplicates, `Duplicate routes found: ${duplicates.join(', ')}`).toHaveLength(0);
  });

  it('should redirect legacy tool aliases', () => {
    const legacyRedirects = [
      '/tools/convert/image',
      '/tools/convert/pdf',
      '/tools/pdf/sign',
      '/tools/pdf/redact',
    ];
    for (const path of legacyRedirects) {
      const route = routesConfig.find((r) => r.path === path);
      expect(route, `Missing legacy redirect: ${path}`).toBeDefined();
    }
  });
});
