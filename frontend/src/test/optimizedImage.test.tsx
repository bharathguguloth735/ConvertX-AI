import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { OptimizedImage } from '@/components/common/OptimizedImage';

describe('OptimizedImage Component (WebP & AVIF Delivery)', () => {
  it('renders picture element with AVIF and WebP sources for modern browsers', () => {
    const { container } = render(
      <OptimizedImage
        src="/assets/banner.png"
        alt="Platform Banner"
        width={800}
        height={400}
        aspectRatio="2/1"
      />
    );

    const picture = container.querySelector('picture');
    expect(picture).toBeDefined();

    const avifSource = container.querySelector('source[type="image/avif"]') as HTMLSourceElement;
    expect(avifSource).toBeDefined();
    expect(avifSource.srcset).toContain('/assets/banner.avif');

    const webpSource = container.querySelector('source[type="image/webp"]') as HTMLSourceElement;
    expect(webpSource).toBeDefined();
    expect(webpSource.srcset).toContain('/assets/banner.webp');

    const img = screen.getByRole('img');
    expect(img).toBeDefined();
    expect(img.getAttribute('src')).toBe('/assets/banner.png');
    expect(img.getAttribute('alt')).toBe('Platform Banner');
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(img.getAttribute('decoding')).toBe('async');
  });

  it('sets eager loading when priority is true', () => {
    render(
      <OptimizedImage
        src="/logo.png"
        alt="ConvertX Logo"
        priority={true}
      />
    );

    const img = screen.getByRole('img');
    expect(img.getAttribute('loading')).toBe('eager');
  });

  it('falls back to safe fallbackSrc when image loading fails', () => {
    render(
      <OptimizedImage
        src="/non-existent.jpg"
        fallbackSrc="/favicon-192.png"
        alt="Broken Image Test"
      />
    );

    const img = screen.getByRole('img');
    fireEvent.error(img);

    expect(img.getAttribute('src')).toBe('/favicon-192.png');
  });

  it('accepts explicit custom webpSrc and avifSrc overrides', () => {
    const { container } = render(
      <OptimizedImage
        src="/img.png"
        webpSrc="/custom-path.webp"
        avifSrc="/custom-path.avif"
        alt="Custom Sources"
      />
    );

    const avif = container.querySelector('source[type="image/avif"]') as HTMLSourceElement;
    expect(avif.srcset).toBe('/custom-path.avif');

    const webp = container.querySelector('source[type="image/webp"]') as HTMLSourceElement;
    expect(webp.srcset).toBe('/custom-path.webp');
  });
});
