import { describe, it, expect, beforeEach } from 'vitest';
import { render } from '@testing-library/react';
import { FileFlowBackground } from '../FileFlowBackground';
import { useThemeStore } from '@/store/themeStore';

describe('FileFlowBackground Component', () => {
  beforeEach(() => {
    useThemeStore.setState({ bgStyle: 'default' });
  });

  it('uses softened warm-white canvas and subtle red-shaded ambient overlays by default', () => {
    const { container } = render(<FileFlowBackground />);
    const root = container.firstElementChild as HTMLElement | null;
    expect(root).not.toBeNull();
    expect(root?.className).toContain('bg-[#FFFDFD]');
    expect(root?.className).not.toContain('bg-[#FFFBFB]');

    const html = container.innerHTML;
    expect(html).toContain('rgba(254,226,226,0.05)');
    expect(html).not.toContain('rgba(254,226,226,0.105)');
    expect(html).toContain('rgba(220,38,38,0.025)');
  });
});
