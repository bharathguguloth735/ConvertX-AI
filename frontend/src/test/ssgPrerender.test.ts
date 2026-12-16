import { describe, it, expect } from 'vitest';
// @ts-expect-error JS module without declaration file
import { generatePrerenderedHtml } from '../../scripts/prerender-ssg.mjs';

describe('Static Site Generation (SSG) Pre-rendering Engine', () => {
  const mockTemplate = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Default App</title>
</head>
<body>
  <div id="root"></div>
</body>
</html>`;

  it('injects customized title and meta description for public routes', () => {
    const route = {
      path: '/pricing',
      title: 'ConvertXAI - Transparent Pricing',
      description: 'Affordable, flexible plans for everyone.',
      keywords: 'pricing, plans, subscription',
      heading: 'Simple Pricing',
      subheading: 'Choose the best plan for your needs.',
    };

    const result = generatePrerenderedHtml(mockTemplate, route);
    expect(result).toContain('<title>ConvertXAI - Transparent Pricing</title>');
    expect(result).toContain('<meta name="description" content="Affordable, flexible plans for everyone." />');
    expect(result).toContain('<meta name="keywords" content="pricing, plans, subscription" />');
    expect(result).toContain('<link rel="canonical" href="https://convertx-ai.vercel.app/pricing" />');
  });

  it('injects OpenGraph and Twitter Card social preview tags', () => {
    const route = {
      path: '/tools',
      title: 'ConvertXAI - 50+ Online Tools',
      description: 'Free file converters and media editors.',
      keywords: 'tools, converters',
      heading: 'All Tools',
      subheading: 'Convert anything.',
    };

    const result = generatePrerenderedHtml(mockTemplate, route);
    expect(result).toContain('<meta property="og:title" content="ConvertXAI - 50+ Online Tools" />');
    expect(result).toContain('<meta property="og:url" content="https://convertx-ai.vercel.app/tools" />');
    expect(result).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(result).toContain('"@type": "WebApplication"');
  });

  it('injects pre-rendered semantic HTML inside #root for search engine web crawlers', () => {
    const route = {
      path: '/',
      title: 'ConvertXAI Home',
      description: 'All in one file processor.',
      keywords: 'convert',
      heading: 'High-Performance File Conversion',
      subheading: '100% Free and Private.',
    };

    const result = generatePrerenderedHtml(mockTemplate, route);
    expect(result).toContain('<div id="prerender-content"');
    expect(result).toContain('<h1>High-Performance File Conversion</h1>');
    expect(result).toContain('<p>100% Free and Private.</p>');
    expect(result).toContain('<nav aria-label="Main Navigation">');
  });

  it('replaces existing canonical/meta tags without duplicates and supports preloader root markup', () => {
    const preloaderTemplate = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="description" content="Default desc" />
  <meta name="keywords" content="default" />
  <meta property="og:title" content="Default OG" />
  <link rel="canonical" href="https://convertx-ai.vercel.app/" />
  <title>Default</title>
</head>
<body>
  <div id="root">
    <div class="cx-preloader">Skeleton</div>
  </div>
</body>
</html>`;

    const route = {
      path: '/tools/pdf/compress',
      title: 'ConvertXAI - Compress PDF',
      description: 'Shrink PDFs cleanly online.',
      keywords: 'compress pdf',
      heading: 'Compress PDF Online',
      subheading: 'Reduce PDF size.',
    };

    const result = generatePrerenderedHtml(preloaderTemplate, route);
    expect(result.match(/<link rel="canonical"/g)).toHaveLength(1);
    expect(result.match(/<meta name="description"/g)).toHaveLength(1);
    expect(result.match(/<meta property="og:title"/g)).toHaveLength(1);
    expect(result).toContain('<link rel="canonical" href="https://convertx-ai.vercel.app/tools/pdf/compress" />');
    expect(result).toContain('<div id="prerender-content"');
    expect(result).not.toContain('display:none');
    expect(result).toContain('<div class="cx-preloader">Skeleton</div>');
  });
});
