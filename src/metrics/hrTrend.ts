// Tempo bzw. Leistung bei gleicher Herzfrequenz, über Einheiten vergleichbar.

import type { DerivedSession, Day, TrackPoint } from '../types';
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
export function valuesByHrZone(track: TrackPoint[], sport: 'cycling' | 'running', zoneLowerBounds: number[]) {
  const zones = zoneLowerBounds.map(() => ({ sec: 0, sum: 0 }));
  track.forEach((p) => {
    const { hr } = p;
    if (p.t < WARMUP_SEC || !hr) return;
    // Auf der Rolle fehlt das Tempo; beim Lauf ist es der Messwert selbst.
    if (p.speed == null ? sport === 'running' : p.speed < MIN_MOVING_SPEED) return;
    const zone = zones[Math.max(0, zoneLowerBounds.findLastIndex((lower) => hr >= lower))];
    zone.sec += p.dt;
    zone.sum += ((sport === 'running' ? p.speed : p.power) ?? 0) * p.dt;
  });
  return zones.map(({ sec, sum }) => {
    if (sec < MIN_SECONDS_IN_RANGE || !sum) return null;
    return sport === 'running' ? 1000 / (sum / sec) / 60 : sum / sec;
  });
}

/** Punkte und Trendlinie für das Diagramm. `days` = 0 heißt alles. */
export function hrTrend(sessions: DerivedSession[], sport: string, zone: number, days: number, today: Day) {
  const since = days ? addDays(today, -days + 1) : '';
  const used = sessions
    .filter((s) => s.sport === sport && s.date >= since)
    .flatMap((s) => {
      const value = s.hrZoneValues?.[zone];
      return value == null ? [] : [{ date: s.date, startTime: s.startTime, value }];
    })
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
  if (!used.length) return { points: [], trend: null };
  const first = used[0].date;
  const points = used.map((s) => ({ x: daysBetween(first, s.date), date: s.date, value: s.value }));
  const span = points[points.length - 1].x;
  const trend = points.length >= MIN_TREND_SESSIONS ? linearTrend(points.map((p) => ({ x: p.x, y: p.value }))) : null;
  return {
    points: points.map((p) => ({ ...p, trend: trend ? trend.at(p.x) : null })),
    trend: trend && { change: trend.at(span) - trend.at(0), days: span },
  };
}

/**
 * Vergleicht eine Einheit mit den `others` der 42 Tage davor, und zwar in der
 * HF-Zone, in der sie die meiste Zeit verbracht hat. null bei zu wenig Daten.
 */
export function compareAtHr(session: DerivedSession, others: DerivedSession[]) {
  const values = session.hrZoneValues ?? [];
  const zone = values.reduce<number>(
    (best, v, i) => (v != null && (best < 0 || session.hrZoneSeconds[i] > session.hrZoneSeconds[best]) ? i : best),
    -1
  );
  const value = values[zone];
  if (value == null) return null;
  const since = addDays(session.date, -BASELINE_DAYS);
  const baseline = others
    .filter((s) => s.id !== session.id && s.sport === session.sport && s.date >= since && s.startTime < session.startTime)
    .flatMap((s) => s.hrZoneValues?.[zone] ?? []);
  if (baseline.length < MIN_BASELINE_SESSIONS) return null;
  const average = mean(baseline);
  return { zone, value, average, diff: value - average, count: baseline.length };
}
