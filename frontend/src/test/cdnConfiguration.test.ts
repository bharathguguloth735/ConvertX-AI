import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('CDN Configuration for Static Frontend Assets', () => {
  const deploymentDir = path.resolve(__dirname, '../../../deployment/cdn');

  it('verifies Cloudflare Edge Worker config enforces immutable cache headers for /assets/', () => {
    const cfWorkerPath = path.resolve(deploymentDir, 'cloudflare-workers-cache.js');
    expect(fs.existsSync(cfWorkerPath)).toBe(true);

    const content = fs.readFileSync(cfWorkerPath, 'utf-8');
    expect(content).toContain('max-age=31536000, immutable');
    expect(content).toContain('/assets/');
    expect(content).toContain('stale-while-revalidate');
  });

  it('verifies AWS CloudFront distribution template configures caching policy and SPA error rewrites', () => {
    const cfDistPath = path.resolve(deploymentDir, 'cloudfront-distribution.json');
    expect(fs.existsSync(cfDistPath)).toBe(true);

    const dist = JSON.parse(fs.readFileSync(cfDistPath, 'utf-8'));
    expect(dist.Enabled).toBe(true);
    expect(dist.CacheBehaviors.Items[0].PathPattern).toBe('/assets/*');
    expect(dist.CustomErrorResponses.Items[0].ResponsePagePath).toBe('/index.html');
  });

  it('verifies Nginx CDN reverse proxy config specifies proxy_cache_path and immutable headers', () => {
    const nginxCdnPath = path.resolve(deploymentDir, 'nginx-cdn.conf');
    expect(fs.existsSync(nginxCdnPath)).toBe(true);

    const content = fs.readFileSync(nginxCdnPath, 'utf-8');
    expect(content).toContain('proxy_cache_path');
    expect(content).toContain('Cache-Control "public, max-age=31536000, immutable"');
    expect(content).toContain('gzip_types');
  });
});
