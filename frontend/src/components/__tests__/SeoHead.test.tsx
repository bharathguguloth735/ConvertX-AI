import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render } from '@testing-library/react';
import { SeoHead } from '../SeoHead';

describe('SeoHead Component (Pillar 3: Organic SEO Engine)', () => {
  beforeEach(() => {
    document.title = '';
    document.head.innerHTML = '';
  });

  afterEach(() => {
    document.head.innerHTML = '';
  });

  it('sets document.title and meta description correctly', () => {
    render(
      <SeoHead
        title="Merge PDF Files Online"
        description="Free and instant PDF merger tool with no limits."
        canonicalPath="/tools/pdf/merge"
      />
    );

    expect(document.title).toBe('ConvertXAI - Merge PDF Files Online');
    expect(document.title).not.toContain('—');

    const descMeta = document.querySelector('meta[name="description"]');
    expect(descMeta).not.toBeNull();
    expect(descMeta?.getAttribute('content')).toBe('Free and instant PDF merger tool with no limits.');

    const canonical = document.querySelector('link[rel="canonical"]');
    expect(canonical).not.toBeNull();
    expect(canonical?.getAttribute('href')).toBe('https://convertx-ai.vercel.app/tools/pdf/merge');
  });

  it('deduplicates existing canonical and description tags in document.head', () => {
    document.head.innerHTML = `
      <meta name="description" content="Stale desc 1" />
      <meta name="description" content="Stale desc 2" />
      <link rel="canonical" href="https://convertx-ai.vercel.app/" />
      <link rel="canonical" href="https://convertx-ai.vercel.app/old" />
    `;

    render(
      <SeoHead
        title="Compress PDF"
        description="Fresh PDF compression description."
        canonicalPath="/tools/pdf/compress"
      />
    );

    const canonicals = document.querySelectorAll('link[rel="canonical"]');
    expect(canonicals).toHaveLength(1);
    expect(canonicals[0].getAttribute('href')).toBe('https://convertx-ai.vercel.app/tools/pdf/compress');

    const descriptions = document.querySelectorAll('meta[name="description"]');
    expect(descriptions).toHaveLength(1);
    expect(descriptions[0].getAttribute('content')).toBe('Fresh PDF compression description.');
  });

  it('automatically resolves tool metadata and OpenGraph tags when toolId is provided', () => {
    render(<SeoHead toolId="pdf-merge" canonicalPath="/tools/pdf/merge" />);

    expect(document.title).toBe('ConvertXAI - Merge PDF');
    expect(document.title).not.toContain('—');

    const ogTitle = document.querySelector('meta[property="og:title"]');
    expect(ogTitle?.getAttribute('content')).toBe('ConvertXAI - Merge PDF');

    const ogSite = document.querySelector('meta[property="og:site_name"]');
    expect(ogSite?.getAttribute('content')).toBe('ConvertXAI');

    const twitterCard = document.querySelector('meta[name="twitter:card"]');
    expect(twitterCard?.getAttribute('content')).toBe('summary_large_image');
  });

  it('injects valid Schema.org JSON-LD microdata for Google Rich Snippets', () => {
    render(<SeoHead toolId="pdf-split" canonicalPath="/tools/pdf/split" />);

    const scriptTag = document.getElementById('seo-structured-data-jsonld');
    expect(scriptTag).not.toBeNull();
    expect(scriptTag?.getAttribute('type')).toBe('application/ld+json');

    const schemaJson = JSON.parse(scriptTag?.textContent || '{}');
    expect(schemaJson['@context']).toBe('https://schema.org');
    expect(schemaJson['@type']).toBe('WebApplication');
    expect(schemaJson.applicationCategory).toBe('UtilitiesApplication');
    expect(schemaJson.aggregateRating).toBeDefined();
    expect(schemaJson.aggregateRating.ratingValue).toBe('4.9');
  });
});

