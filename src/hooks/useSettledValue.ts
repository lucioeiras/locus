import { useEffect, useState } from 'react';

/**
 * Returns `value` once it has stayed the same for `delayMs`; until then it
 * returns the last settled value. Used to run costlier work only after the
 * user pauses typing.
 */
export function useSettledValue<T>(value: T, delayMs: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    if (Object.is(settled, value)) return;
    const timer = setTimeout(() => setSettled(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, settled, delayMs]);
  return settled;
}
