// Erkennt nach einem Update, welche Release Notes noch nicht gezeigt wurden.

import { version as APP_VERSION } from '../../package.json';
import { RELEASES, type Release } from '../config/releaseNotes';

export { APP_VERSION };

const STORAGE_KEY = 'trainingsanalyse:seen-version';

function isNewer(a: string, b: string) {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number));
  const i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && x[i] > y[i];
}

/**
 * Liefert einmalig die Release Notes seit der zuletzt geöffneten Version, sonst
 * eine leere Liste. Bis 1.1.0 wurde keine Version gemerkt: Dann verraten
 * vorhandene Daten (`hasData`), dass es ein Update und keine neue Installation ist.
 */
export function takeUnseenReleases(hasData: boolean): Release[] {
  try {
    const seen = localStorage.getItem(STORAGE_KEY);
    if (seen === APP_VERSION) return [];
    localStorage.setItem(STORAGE_KEY, APP_VERSION);
    if (seen) return RELEASES.filter((r) => isNewer(r.version, seen));
    return hasData ? RELEASES.slice(0, 1) : [];
  } catch {
    return []; // Ohne Speicher käme der Hinweis bei jedem Start.
  }
}
