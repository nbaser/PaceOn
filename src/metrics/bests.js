// Bestwerte je Einheit mit Rang und Leistungskurve im Zeitvergleich.

import { POWER_CURVE_WINDOWS } from './power';
import { addDays, daysBetween, linearTrend } from './utils';

export const RANK_DAYS = 90;
export const CURVE_DAYS = 42;
export const MIN_HARD_RIDES = 4;
const HARD_RIDE_SHARE = 0.9; // beste 20 Minuten ab 90 % der FTP
const FORECAST_DAYS = 28;

const BESTS = {
  cycling: [
    ['1 min', (s) => s.powerCurve?.[60], 'W'],
    ['5 min', (s) => s.powerCurve?.[300], 'W'],
    ['20 min', (s) => s.powerCurve?.[1200], 'W'],
  ],
  running: [
    ['1 km', (s) => s.bestTimes?.[1000], 'sec'],
    ['5 km', (s) => s.bestTimes?.[5000], 'sec'],
  ],
};

/** Bestwerte einer Einheit mit Rang unter allen Einheiten der 90 Tage bis zu ihrem Datum. */
export function sessionBests(session, sessions) {
  const since = addDays(session.date, -RANK_DAYS);
  const peers = sessions.filter((s) => s.sport === session.sport && s.date >= since && s.startTime <= session.startTime);
  return (BESTS[session.sport] ?? []).flatMap(([label, pick, unit]) => {
    const value = pick(session);
    if (!value) return [];
    const values = peers.map(pick).filter(Boolean);
    const better = values.filter((v) => (unit === 'sec' ? v < value : v > value)).length;
    return [{ label, value, unit, rank: better + 1, of: values.length }];
  });
}

/** Beste Leistung je Zeitfenster: letzte 6 Wochen und die 6 Wochen davor. */
export function comparePowerCurves(sessions, today) {
  const rides = sessions.filter((s) => s.powerCurve);
  const between = (from, to) => rides.filter((s) => s.date > from && s.date <= to);
  const middle = addDays(today, -CURVE_DAYS);
  const current = between(middle, today);
  const previous = between(addDays(middle, -CURVE_DAYS), middle);
  const best = (list, w) => Math.max(0, ...list.map((s) => s.powerCurve[w] ?? 0)) || null;
  return {
    currentRides: current.length,
    previousRides: previous.length,
    rows: POWER_CURVE_WINDOWS.map((w) => ({ window: w, current: best(current, w), previous: best(previous, w) })),
  };
}

/**
 * FTP-Schätzung aus harten Fahrten (95 % der besten 20 Minuten) mit Trend und
 * Ausblick auf 4 Wochen. Lockere Fahrten zählen nicht, sie zeigen keine
 * Maximalleistung. `forecast` erst ab 4 harten Fahrten über mindestens 4 Wochen.
 */
export function ftpTrend(sessions, today) {
  const since = addDays(today, -RANK_DAYS);
  const rides = sessions
    .filter((s) => s.sport === 'cycling' && s.date >= since && s.powerCurve?.[1200] >= HARD_RIDE_SHARE * s.ftp)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
  const estimates = rides.map((s) => ({ date: s.date, value: Math.round(s.powerCurve[1200] * 0.95) }));
  if (estimates.length < MIN_HARD_RIDES || daysBetween(estimates[0].date, estimates.at(-1).date) < FORECAST_DAYS) {
    return { estimates, forecast: null };
  }
  const trend = linearTrend(estimates.map((e) => ({ x: daysBetween(since, e.date), y: e.value })));
  const date = addDays(today, FORECAST_DAYS);
  const value = trend.at(daysBetween(since, date));
  const { spread } = trend;
  return { estimates, forecast: { date, low: Math.round(value - spread), high: Math.round(value + spread), perMonth: trend.slope * 30 } };
}
