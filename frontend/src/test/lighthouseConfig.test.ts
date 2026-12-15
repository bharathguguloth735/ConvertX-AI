import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Lighthouse CI Configuration & Performance Assertions', () => {
  const lighthousercPath = path.resolve(__dirname, '../../.lighthouserc.json');

  it('verifies .lighthouserc.json file exists and is valid JSON', () => {
    expect(fs.existsSync(lighthousercPath)).toBe(true);
    const content = fs.readFileSync(lighthousercPath, 'utf-8');
    const config = JSON.parse(content);
    expect(config).toBeDefined();
    expect(config.ci).toBeDefined();
  });

  it('enforces collection settings targeting Single Page Application build distribution', () => {
    const config = JSON.parse(fs.readFileSync(lighthousercPath, 'utf-8'));
    const collect = config.ci.collect;

    expect(collect.staticDistDir).toBe('./dist');
    expect(collect.isSinglePageApplication).toBe(true);
    expect(collect.numberOfRuns).toBeGreaterThanOrEqual(3);
    expect(collect.url).toContain('http://localhost:5175/');
    expect(collect.url).toContain('http://localhost:5175/tools');
    expect(collect.url).toContain('http://localhost:5175/pricing');
  });

  it('enforces strict Lighthouse scoring assertions (Performance >= 90%, A11y >= 95%, SEO >= 95%)', () => {
    const config = JSON.parse(fs.readFileSync(lighthousercPath, 'utf-8'));
    const assertions = config.ci.assert.assertions;

    expect(assertions['categories:performance']).toEqual(['error', { minScore: 0.90 }]);
    expect(assertions['categories:accessibility']).toEqual(['error', { minScore: 0.95 }]);
    expect(assertions['categories:best-practices']).toEqual(['error', { minScore: 0.90 }]);
    expect(assertions['categories:seo']).toEqual(['error', { minScore: 0.95 }]);
  });

  it('enforces Core Web Vitals thresholds (CLS <= 0.1, LCP <= 2500ms, FCP <= 1800ms, TBT <= 300ms)', () => {
    const config = JSON.parse(fs.readFileSync(lighthousercPath, 'utf-8'));
    const assertions = config.ci.assert.assertions;

    expect(assertions['cumulative-layout-shift'][1].maxNumericValue).toBeLessThanOrEqual(0.10);
    expect(assertions['largest-contentful-paint'][1].maxNumericValue).toBeLessThanOrEqual(2500);
    expect(assertions['first-contentful-paint'][1].maxNumericValue).toBeLessThanOrEqual(1800);
    expect(assertions['total-blocking-time'][1].maxNumericValue).toBeLessThanOrEqual(300);
  });
});
