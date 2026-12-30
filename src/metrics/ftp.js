// FTP-Realitätscheck: Vorschlag aus der besten 20-Minuten-Leistung.

import { addDays } from './utils';

export const FTP_WINDOW_DAYS = 90;
const TOLERANCE = 0.03;

/**
 * Vergleicht die eingestellte FTP mit 95 % der besten 20-Minuten-Leistung der
 * letzten 90 Tage. status: 'none' (keine passende Fahrt), 'raise', 'ok', 'lower'.
 */
export function ftpCheck(sessions, ftp, today) {
  const since = addDays(today, -FTP_WINDOW_DAYS);
  const best = sessions
    .filter((s) => s.sport === 'cycling' && s.date >= since && s.powerCurve?.[1200] > 0)
    .reduce((top, s) => (!top || s.powerCurve[1200] > top.powerCurve[1200] ? s : top), null);
  if (!best) return { status: 'none' };

  const best20 = best.powerCurve[1200];
  const suggestion = Math.round(best20 * 0.95);
  const deviation = suggestion / ftp - 1;
  let status = 'ok';
  if (deviation > TOLERANCE) status = 'raise';
  else if (deviation < -TOLERANCE) status = 'lower';
  return { status, best20, suggestion, session: best };
}
