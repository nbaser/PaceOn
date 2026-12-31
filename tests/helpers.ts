// Künstliche Einheiten, keine echten Trainingsdaten.

import type { ActivityRecord, Athlete, DerivedSession, StoredSession } from '../src/types';

// Bewusst ohne die später dazugekommenen Felder, wie aus einem älteren Backup.
export const ATHLETE = { ftp: 200, maxHr: 190, restHr: 50, thresholdHr: 170, hrZones: [0, 129, 148, 163, 176] } as Athlete;

export const range = <T>(n: number, fn: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => fn(i));

/** Einheit mit nur den Kennzahlen, die ein Test braucht. */
export const derived = (session: Partial<DerivedSession>) => session as DerivedSession;

type RawInput = Partial<StoredSession> & { start?: string; seconds?: number; record?: Partial<ActivityRecord>; notes?: string };

/** Rohe Einheit; die `id` vergibt erst die Datenbank. */
export function rawSession({ sport = 'running', start = '2026-05-04T08:00:00.000Z', seconds = 3600, record = {}, ...rest }: RawInput = {}) {
  return {
    importVersion: 2,
    sourceFile: `${sport}-${start}.fit`,
    sport,
    startTime: start,
    endTime: new Date(Date.parse(start) + seconds * 1000).toISOString(),
    durationSec: seconds,
    distanceM: 10000,
    avgHr: 150,
    maxHr: 165,
    records: range(seconds, (t): ActivityRecord => ({ t, heartRate: 150, power: null, speedMs: null, altitude: null, ...record })),
    ...rest,
  } as StoredSession;
}
