import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useMobileDetect, useScreenSize, useDarkMode } from '../useMobileDetect';

describe('useMobileDetect and screen/theme hooks', () => {
  const originalInnerWidth = window.innerWidth;
  const originalInnerHeight = window.innerHeight;

  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  afterEach(() => {
    window.innerWidth = originalInnerWidth;
    window.innerHeight = originalInnerHeight;
    vi.restoreAllMocks();
  });

  describe('useMobileDetect', () => {
    it('returns true when window innerWidth is below default breakpoint (768px)', () => {
      window.innerWidth = 500;

      vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
        matches: true,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      } as any));

      const { result } = renderHook(() => useMobileDetect());
      expect(result.current).toBe(true);
    });

    it('returns false when window innerWidth is above default breakpoint (768px)', () => {
      window.innerWidth = 1024;
      vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      } as any));

      const { result } = renderHook(() => useMobileDetect());
      expect(result.current).toBe(false);
    });

    it('respects a custom breakpoint parameter', () => {
      window.innerWidth = 800;
      const customBreakpoint = 900;
      let matchedQuery = '';

      vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => {
        matchedQuery = query;
        return {
          matches: true,
          media: query,
          onchange: null,
          addListener: vi.fn(),
          removeListener: vi.fn(),
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          dispatchEvent: vi.fn(),
        } as any;
      });

      const { result } = renderHook(() => useMobileDetect(customBreakpoint));
      expect(matchedQuery).toBe(`(max-width: ${customBreakpoint - 1}px)`);
      expect(result.current).toBe(true);
    });

    it('reacts dynamically to media query change events', () => {
      let listener: ((e: any) => void) | null = null;

      vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn((event, handler) => {
          if (event === 'change') listener = handler;
        }),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      } as any));

      const { result } = renderHook(() => useMobileDetect());
      expect(result.current).toBe(false);

      act(() => {
        if (listener) {
          listener({ matches: true } as any);
        }
      });

      expect(result.current).toBe(true);
    });
  });

  describe('useScreenSize', () => {
    it('returns the initial window dimensions', () => {
      window.innerWidth = 1200;
      window.innerHeight = 800;

      const { result } = renderHook(() => useScreenSize());
      expect(result.current).toEqual({ width: 1200, height: 800 });
    });

    it('updates dimensions when resize event is triggered', () => {
      window.innerWidth = 1200;
      window.innerHeight = 800;

      const { result } = renderHook(() => useScreenSize());

      act(() => {
        window.innerWidth = 640;
        window.innerHeight = 480;
        window.dispatchEvent(new Event('resize'));
      });

      expect(result.current).toEqual({ width: 640, height: 480 });
    });
  });

  describe('useDarkMode', () => {
    it('reads initial value from localStorage if available', () => {
      localStorage.setItem('convertxai-dark-mode', 'true');

      const { result } = renderHook(() => useDarkMode());
      expect(result.current.dark).toBe(true);
      expect(document.documentElement.classList.contains('dark')).toBe(true);
    });

    it('falls back to prefers-color-scheme media query when localStorage is empty', () => {
      vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
        matches: query.includes('dark'),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      } as any));

      const { result } = renderHook(() => useDarkMode());
      expect(result.current.dark).toBe(true);
      expect(document.documentElement.classList.contains('dark')).toBe(true);
    });

    it('toggles dark mode, updates HTML class, and saves to localStorage', () => {
      localStorage.setItem('convertxai-dark-mode', 'false');

      const { result } = renderHook(() => useDarkMode());
      expect(result.current.dark).toBe(false);
      expect(document.documentElement.classList.contains('dark')).toBe(false);

      act(() => {
        result.current.toggle();
      });

      expect(result.current.dark).toBe(true);
      expect(localStorage.getItem('convertxai-dark-mode')).toBe('true');
      expect(document.documentElement.classList.contains('dark')).toBe(true);

      act(() => {
        result.current.toggle();
      });

      expect(result.current.dark).toBe(false);
      expect(localStorage.getItem('convertxai-dark-mode')).toBe('false');
      expect(document.documentElement.classList.contains('dark')).toBe(false);
    });
  });
});
