import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('PWA & Service Worker Configuration', () => {
  const publicDir = path.resolve(__dirname, '../../public');

  it('contains valid manifest.json with required PWA attributes', () => {
    const manifestPath = path.join(publicDir, 'manifest.json');
    expect(fs.existsSync(manifestPath)).toBe(true);

    const manifestContent = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
    expect(manifestContent.name).toBeTruthy();
    expect(manifestContent.short_name).toBeTruthy();
    expect(manifestContent.start_url).toBe('/');
    expect(manifestContent.display).toBe('standalone');
    expect(Array.isArray(manifestContent.icons)).toBe(true);
    expect(manifestContent.icons.length).toBeGreaterThan(0);
  });

  it('contains offline fallback page (offline.html)', () => {
    const offlinePath = path.join(publicDir, 'offline.html');
    expect(fs.existsSync(offlinePath)).toBe(true);
    const content = fs.readFileSync(offlinePath, 'utf-8');
    expect(content).toContain('Offline');
  });

  it('contains production service worker (sw.js) with caching strategy', () => {
    const swPath = path.join(publicDir, 'sw.js');
    expect(fs.existsSync(swPath)).toBe(true);
    const content = fs.readFileSync(swPath, 'utf-8');
    expect(content).toContain('CACHE_NAME');
    expect(content).toContain('install');
    expect(content).toContain('activate');
    expect(content).toContain('fetch');
  });
});
