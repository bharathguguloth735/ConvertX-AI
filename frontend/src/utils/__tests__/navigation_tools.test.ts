import { describe, it, expect } from 'vitest';

// Pure logic mirror to test back-to-tools navigation logic in isolation
function inferToolCategory(pathname: string, defaultCategory?: string): string {
  if (defaultCategory) return defaultCategory;
  const path = pathname.toLowerCase();
  if (path.includes('/pdf')) return 'pdf';
  if (path.includes('/image')) return 'image';
  if (path.includes('/audio')) return 'audio';
  if (path.includes('/video')) return 'video';
  if (path.includes('/ai')) return 'ai';
  if (path.includes('/social')) return 'social';
  if (path.includes('/document') || path.includes('/word')) return 'document';
  return 'all';
}

function resolveBackToToolsUrl(
  locationState: { from?: string } | null | undefined,
  sessionStorageMap: Record<string, string>,
  pathname: string,
  defaultCategory?: string
): string {
  // 1. Explicit previous route state from caller
  if (locationState && typeof locationState.from === 'string') {
    return locationState.from;
  }

  const inferred = inferToolCategory(pathname, defaultCategory);

  // 2. Saved last tools view from sessionStorage
  try {
    const saved = sessionStorageMap['convertxai_last_tools_view'];
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed.category && (parsed.category === inferred || inferred === 'all')) {
        const params = new URLSearchParams();
        if (parsed.category !== 'all') params.set('category', parsed.category);
        if (parsed.query) params.set('q', parsed.query);
        const qs = params.toString();
        return `/tools${qs ? `?${qs}` : ''}`;
      }
    }
    const savedCat = sessionStorageMap['convertxai_last_tools_category'];
    if (savedCat && (savedCat === inferred || inferred === 'all') && savedCat !== 'all') {
      return `/tools?category=${encodeURIComponent(savedCat)}`;
    }
  } catch {}

  // 3. Fallback to inferred category of current tool
  if (inferred && inferred !== 'all') {
    return `/tools?category=${inferred}`;
  }

  return '/tools';
}

describe('Back to Tools Navigation & State Restoration', () => {
  it('correctly infers category from tool pathname', () => {
    expect(inferToolCategory('/tools/pdf/merge')).toBe('pdf');
    expect(inferToolCategory('/tools/pdf/add-pages')).toBe('pdf');
    expect(inferToolCategory('/tools/image/compress')).toBe('image');
    expect(inferToolCategory('/tools/audio/merger')).toBe('audio');
    expect(inferToolCategory('/tools/video/merger')).toBe('video');
    expect(inferToolCategory('/tools/ai/analyzer')).toBe('ai');
    expect(inferToolCategory('/tools/social/download')).toBe('social');
    expect(inferToolCategory('/tools/unknown')).toBe('all');
  });

  it('respects explicit defaultCategory override over pathname', () => {
    expect(inferToolCategory('/tools/custom', 'pdf')).toBe('pdf');
    expect(inferToolCategory('/tools/pdf/merge', 'video')).toBe('video');
  });

  it('prioritizes explicit location.state.from over everything else', () => {
    const state = { from: '/tools?category=pdf&q=compress' };
    const session = {
      convertxai_last_tools_view: JSON.stringify({ category: 'image', query: 'crop', scrollY: 300 }),
    };

    const target = resolveBackToToolsUrl(state, session, '/tools/pdf/compress');
    expect(target).toBe('/tools?category=pdf&q=compress');
  });

  it('restores last view from sessionStorage when state is lost (e.g. after refresh)', () => {
    const session = {
      convertxai_last_tools_view: JSON.stringify({ category: 'pdf', query: 'split', scrollY: 420 }),
    };

    const target = resolveBackToToolsUrl(null, session, '/tools/pdf/split');
    expect(target).toBe('/tools?category=pdf&q=split');
  });

  it('falls back to inferred category if session view is for a different category', () => {
    // User was looking at audio tools earlier, but is now directly on a pdf tool
    const session = {
      convertxai_last_tools_view: JSON.stringify({ category: 'audio', query: 'mp3', scrollY: 100 }),
    };

    const target = resolveBackToToolsUrl(null, session, '/tools/pdf/compress');
    expect(target).toBe('/tools?category=pdf');
  });

  it('falls back to /tools when on a generic or unknown tool path without history', () => {
    const target = resolveBackToToolsUrl(null, {}, '/unknown-tool');
    expect(target).toBe('/tools');
  });
});
