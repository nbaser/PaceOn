import { useEffect, useState } from 'react';
import { localDay } from '../metrics/utils';

/** Heutiger Kalendertag. Bleibt die App über Nacht offen, stimmt er beim Zurückkehren wieder. */
export function useToday() {
  const [today, setToday] = useState(() => localDay(new Date()));
  useEffect(() => {
    const update = () => setToday(localDay(new Date()));
    window.addEventListener('focus', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.removeEventListener('focus', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  return today;
}
