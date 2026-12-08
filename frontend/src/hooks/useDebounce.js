import { useState, useEffect } from 'react';

/**
 * useDebounce Hook
 * Debounces any fast-changing value (e.g. search input text) by a specified delay in ms.
 *
 * @param {*} value The value to debounce
 * @param {number} delay Delay in milliseconds (default: 400ms)
 * @returns The debounced value
 */
export function useDebounce(value, delay = 400) {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => {
      clearTimeout(handler);
    };
  }, [value, delay]);

  return debouncedValue;
}

export default useDebounce;
