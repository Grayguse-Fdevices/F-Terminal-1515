import { useEffect, useState } from 'react';
/** Re-renders on a wall-clock interval (aligned to the second). */
export function useNow(ms = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let id: ReturnType<typeof setInterval>;
    const t = setTimeout(() => { setNow(Date.now()); id = setInterval(() => setNow(Date.now()), ms); }, ms - (Date.now() % ms));
    return () => { clearTimeout(t); clearInterval(id); };
  }, [ms]);
  return now;
}
