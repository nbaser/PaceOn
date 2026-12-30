// Künstliche Einheiten, keine echten Trainingsdaten.

export const ATHLETE = { ftp: 200, maxHr: 190, restHr: 50, thresholdHr: 170, hrZones: [0, 129, 148, 163, 176] };

export const range = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));

export function rawSession({ sport = 'running', start = '2026-05-04T08:00:00.000Z', seconds = 3600, record = {}, ...rest } = {}) {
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
    records: range(seconds, (t) => ({ t, heartRate: 150, power: null, speedMs: null, altitude: null, ...record })),
    ...rest,
  };
}
