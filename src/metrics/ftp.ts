// FTP-Realitätscheck: Vorschlag aus der besten 20-Minuten-Leistung.

import type { DerivedSession, Day } from '../types';
import { addDays } from './utils';

export const FTP_WINDOW_DAYS = 90;
const TOLERANCE = 0.03;

type FtpCheckResult =
  | { status: 'none' }
  | { status: 'raise' | 'ok' | 'lower'; best20: number; suggestion: number; session: DerivedSession };

/**
 * Vergleicht die eingestellte FTP mit 95 % der besten 20-Minuten-Leistung der
 * letzten 90 Tage. status: 'none' (keine passende Fahrt), 'raise', 'ok', 'lower'.
 */
export function ftpCheck(sessions: DerivedSession[], ftp: number, today: Day): FtpCheckResult {
  const since = addDays(today, -FTP_WINDOW_DAYS);
  let session: DerivedSession | null = null;
  let best20 = 0;
  for (const s of sessions) {
    const value = s.powerCurve?.[1200] ?? 0;
    if (s.sport === 'cycling' && s.date >= since && value > best20) [session, best20] = [s, value];
  }
  if (!session) return { status: 'none' };

  const suggestion = Math.round(best20 * 0.95);
  const deviation = suggestion / ftp - 1;
  let status: 'raise' | 'ok' | 'lower' = 'ok';
  if (deviation > TOLERANCE) status = 'raise';
  else if (deviation < -TOLERANCE) status = 'lower';
  return { status, best20, suggestion, session };
}
