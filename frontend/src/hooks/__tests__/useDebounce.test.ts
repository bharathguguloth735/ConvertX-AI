import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useDebounce } from '../useDebounce';

describe('useDebounce hook', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('immediately returns initial value upon mounting', () => {
    const { result } = renderHook(() => useDebounce('hello', 300));
    expect(result.current).toBe('hello');
  });

  it('updates debounced value only after specified delay elapses', () => {
    const { result, rerender } = renderHook(({ val }) => useDebounce(val, 400), {
      initialProps: { val: 'first' },
    });

    expect(result.current).toBe('first');

    rerender({ val: 'second' });
    // Not updated yet
    expect(result.current).toBe('first');

    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(result.current).toBe('first');

    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(result.current).toBe('second');
  });

  it('cancels intermediate timeouts when value changes rapidly before delay', () => {
    const { result, rerender } = renderHook(({ val }) => useDebounce(val, 300), {
      initialProps: { val: 'search_a' },
    });

    rerender({ val: 'search_ab' });
    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(result.current).toBe('search_a');

    rerender({ val: 'search_abc' });
    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(result.current).toBe('search_a');

    act(() => {
      vi.advanceTimersByTime(160);
    });
    expect(result.current).toBe('search_abc');
  });
});
