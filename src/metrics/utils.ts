// Kleine mathematische Helfer, die von mehreren Metrik-Modulen genutzt werden.

import type { Day } from '../types';

export function mean(values: number[]): number {
  if (!values.length) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Lokaler Kalendertag als JJJJ-MM-TT (nicht der UTC-Tag). */
export function localDay(value: string | number | Date): Day {
  const d = new Date(value);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const isDay = (d: unknown): d is Day => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));

/** Rechnet mit reinen Kalendertagen, daher unabhängig von der Zeitumstellung. */
export function addDays(day: Day, n: number): Day {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Anzahl Tage von `from` bis `to`. */
export function daysBetween(from: Day, to: Day): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
}

/**
 * Ausgleichsgerade durch Punkte {x, y}. `spread` ist die typische Abweichung
 * der Punkte von der Geraden. null, wenn alle x gleich sind.
 */
export function linearTrend(points: { x: number; y: number }[]) {
  const mx = mean(points.map((p) => p.x));
  const my = mean(points.map((p) => p.y));
  const varX = points.reduce((sum, p) => sum + (p.x - mx) ** 2, 0);
  if (!varX) return null;
  const slope = points.reduce((sum, p) => sum + (p.x - mx) * (p.y - my), 0) / varX;
  const at = (x: number) => my + slope * (x - mx);
  const spread = Math.sqrt(points.reduce((sum, p) => sum + (p.y - at(p.x)) ** 2, 0) / Math.max(1, points.length - 2));
  return { slope, at, spread };
}
