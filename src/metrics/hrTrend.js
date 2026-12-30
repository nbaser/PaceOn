// Tempo bzw. Leistung bei gleicher Herzfrequenz, über Einheiten vergleichbar.

import { addDays, daysBetween, linearTrend, mean } from './utils';
import { WARMUP_SEC } from './efficiency';

export const MIN_SECONDS_IN_RANGE = 300;
export const MIN_TREND_SESSIONS = 5;
export const BASELINE_DAYS = 42;
const MIN_BASELINE_SESSIONS = 3;
const MIN_MOVING_SPEED = 0.5; // m/s

/**
 * Je HF-Zone der Ø-Wert: Pace in min/km (Lauf) oder Watt (Rad). Die ersten
 * 10 Minuten und Stillstand zählen nicht; unter 5 Minuten in der Zone: null.
 */
export function valuesByHrZone(track, sport, zoneLowerBounds) {
  const zones = zoneLowerBounds.map(() => ({ sec: 0, sum: 0 }));
  track.forEach((p) => {
    if (p.t < WARMUP_SEC || !p.hr) return;
    // Auf der Rolle fehlt das Tempo; beim Lauf ist es der Messwert selbst.
    if (p.speed == null ? sport === 'running' : p.speed < MIN_MOVING_SPEED) return;
    const zone = zones[Math.max(0, zoneLowerBounds.findLastIndex((lower) => p.hr >= lower))];
    zone.sec += p.dt;
    zone.sum += (sport === 'running' ? p.speed : p.power ?? 0) * p.dt;
  });
  return zones.map(({ sec, sum }) => {
    if (sec < MIN_SECONDS_IN_RANGE || !sum) return null;
    return sport === 'running' ? 1000 / (sum / sec) / 60 : sum / sec;
  });
}

/** Punkte und Trendlinie für das Diagramm. `days` = 0 heißt alles. */
export function hrTrend(sessions, sport, zone, days, today) {
  const since = days ? addDays(today, -days + 1) : '';
  const used = sessions
    .filter((s) => s.sport === sport && s.date >= since && s.hrZoneValues?.[zone] != null)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
  if (!used.length) return { points: [], trend: null };
  const first = used[0].date;
  const points = used.map((s) => ({ x: daysBetween(first, s.date), date: s.date, value: s.hrZoneValues[zone] }));
  const trend = points.length >= MIN_TREND_SESSIONS ? linearTrend(points.map((p) => ({ x: p.x, y: p.value }))) : null;
  return {
    points: points.map((p) => ({ ...p, trend: trend ? trend.at(p.x) : null })),
    trend: trend && { change: trend.at(points.at(-1).x) - trend.at(0), days: points.at(-1).x },
  };
}

/**
 * Vergleicht eine Einheit mit den `others` der 42 Tage davor, und zwar in der
 * HF-Zone, in der sie die meiste Zeit verbracht hat. null bei zu wenig Daten.
 */
export function compareAtHr(session, others) {
  const values = session.hrZoneValues ?? [];
  const zone = values.reduce(
    (best, v, i) => (v != null && (best < 0 || session.hrZoneSeconds[i] > session.hrZoneSeconds[best]) ? i : best),
    -1
  );
  if (zone < 0) return null;
  const since = addDays(session.date, -BASELINE_DAYS);
  const baseline = others.filter(
    (s) =>
      s.id !== session.id &&
      s.sport === session.sport &&
      s.date >= since &&
      s.startTime < session.startTime &&
      s.hrZoneValues?.[zone] != null
  );
  if (baseline.length < MIN_BASELINE_SESSIONS) return null;
  const average = mean(baseline.map((s) => s.hrZoneValues[zone]));
  return { zone, value: values[zone], average, diff: values[zone] - average, count: baseline.length };
}
