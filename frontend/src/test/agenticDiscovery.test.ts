import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const publicDir = resolve(__dirname, '../../public');
const vercelConfigPath = resolve(__dirname, '../../vercel.json');

describe('Agentic Discovery Manifests (llms.txt & ard.json)', () => {
  it('provides a valid public/llms.txt with H1 header, summary blockquote, and Markdown links', () => {
    const content = readFileSync(resolve(publicDir, 'llms.txt'), 'utf8');
    const trimmed = content.trimStart();
    expect(trimmed.startsWith('# ')).toBe(true);
    expect(content).toMatch(/^>\s+.+/m);
    expect(content).toMatch(/\[[^\]]+\]\(https:\/\/convertx-ai\.vercel\.app\/[^)]*\)/);
  });

  it('provides a valid public/.well-known/ard.json conforming to ARD schema requirements', () => {
    const raw = readFileSync(resolve(publicDir, '.well-known/ard.json'), 'utf8');
    const manifest = JSON.parse(raw) as {
      specVersion?: string;
      entries?: Array<{
        identifier?: string;
        displayName?: string;
        type?: string;
        url?: string;
        data?: unknown;
        representativeQueries?: string[];
      }>;
    };

    expect(manifest.specVersion).toBe('0.91');
    expect(Array.isArray(manifest.entries)).toBe(true);
    expect(manifest.entries!.length).toBeGreaterThan(0);

    for (const entry of manifest.entries!) {
      expect(entry.identifier).toMatch(/^urn:air:convertx-ai\.vercel\.app:[a-z0-9-]+:[a-z0-9-]+$/);
      expect(typeof entry.displayName).toBe('string');
      expect(entry.displayName!.length).toBeGreaterThan(0);
      expect(typeof entry.type).toBe('string');
      expect(Boolean(entry.url) !== Boolean(entry.data)).toBe(true);
      expect(Array.isArray(entry.representativeQueries)).toBe(true);
      expect(entry.representativeQueries!.length).toBeGreaterThan(0);
    }
  });

  it('configures non-HTML Content-Type headers and catch-all exclusions in vercel.json', () => {
    const vercelConfig = JSON.parse(readFileSync(vercelConfigPath, 'utf8')) as {
      headers?: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
      rewrites?: Array<{ source: string; destination: string }>;
    };

    const llmsHeaders = vercelConfig.headers?.find((h) => h.source === '/llms.txt');
    const ardHeaders = vercelConfig.headers?.find((h) => h.source === '/.well-known/ard.json');
    expect(llmsHeaders?.headers.some((h) => h.key === 'Content-Type' && h.value.includes('text/markdown'))).toBe(true);
    expect(ardHeaders?.headers.some((h) => h.key === 'Content-Type' && h.value.includes('application/json'))).toBe(true);

    const spaRewrite = vercelConfig.rewrites?.find((r) => r.destination === '/index.html');
    expect(spaRewrite).toBeDefined();
    expect(spaRewrite!.source).toContain('llms');
    expect(spaRewrite!.source).toContain('well-known');
  });
});
