import { useState, useEffect } from 'react';

/**
 * `useDebounce` custom hook
 *
 * Delays updating a value until after a specified delay period has elapsed
 * since the last time the value changed. Commonly used to debounce user input
 * in search bars, live filtering, and form autosave handlers to minimize
 * unnecessary re-renders and backend API requests.
 *
 * @template T - The type of value being debounced.
 * @param {T} value - The dynamic input value to debounce.
 * @param {number} [delayMs=300] - Duration in milliseconds to wait before updating the output value.
 * @returns {T} The debounced value, which synchronizes with the source value once the delay elapses without further changes.
 *
 * @example
 * ```tsx
 * const SearchBox: React.FC = () => {
 *   const [searchQuery, setSearchQuery] = useState('');
 *   const debouncedQuery = useDebounce(searchQuery, 400);
 *
 *   useEffect(() => {
 *     if (debouncedQuery.trim()) {
 *       fetchSearchResults(debouncedQuery);
 *     }
 *   }, [debouncedQuery]);
 *
 *   return (
 *     <input
 *       type="text"
 *       value={searchQuery}
 *       onChange={(e) => setSearchQuery(e.target.value)}
 *       placeholder="Search tools..."
 *     />
 *   );
 * };
 * ```
 */
export function useDebounce<T>(value: T, delayMs: number = 300): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delayMs);

    return () => {
      clearTimeout(handler);
    };
  }, [value, delayMs]);

  return debouncedValue;
}
