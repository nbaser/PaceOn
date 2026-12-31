import { useCallback, useEffect, useState } from 'react';

export type Page = 'dashboard' | 'settings' | 'news';

/** Eigene Adresse je Seite, damit Zurück-Taste und Neuladen funktionieren. */
const HASHES: Record<Page, string> = { dashboard: '', settings: '#einstellungen', news: '#neu' };

const currentPage = () => (Object.keys(HASHES) as Page[]).find((page) => HASHES[page] === window.location.hash) ?? 'dashboard';

export function usePage() {
  const [page, setPage] = useState<Page>(currentPage);

  useEffect(() => {
    const update = () => {
      setPage(currentPage());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);

  const openPage = useCallback((next: Page) => {
    window.location.hash = HASHES[next];
  }, []);

  return { page, openPage };
}
